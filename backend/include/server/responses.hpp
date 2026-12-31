#pragma once
#include "search/query.hpp"
#include <json.hpp>

namespace seek {
class Responses {
  using Json = nlohmann::json;
  Catalog &db;
  const std::vector<Document> &docs;
  bool owner;

  static std::string preview(const std::string &text, const Query &q) {
    std::string folded = text;
    for (auto &c : folded) {
      if (c >= 'A' && c <= 'Z') {
        c += 32;
      }
    }
    size_t found = std::string::npos;
    for (auto &word : q.words) {
      found = std::min(found, folded.find(word));
    }
    size_t start = found == std::string::npos || found < 100 ? 0 : found - 100;
    while (start && ((text[start] & 0xc0) == 0x80)) {
      --start;
    }
    auto end = std::min(text.size(), start + 600);
    while (end < text.size() && ((text[end] & 0xc0) == 0x80)) {
      ++end;
    }

    return text.substr(start, end - start);
  }

  Json explain(const Query &q, Id id) const {
    Json details = Json::array();
    for (size_t j = 0; j < q.words.size(); j++) {
      if (!q.contributes(j)) {
        continue;
      }
      auto &list = db.lookup(q.words[j]);
      auto p = std::lower_bound(list.begin(), list.end(), id,
                                [](auto entry, Id target) { return entry.id < target; });
      if (p != list.end() && p->id == id) {
        details.push_back({{"word", q.words[j]},
                           {"weight", p->weight},
                           {"value", contribution(docs.size(), list.size(), p->weight)}});
      }
    }

    return details;
  }

public:
  Responses(Catalog &catalog, bool authenticated)
      : db(catalog), docs(catalog.lib.docs), owner(authenticated) {}

  Json summary(size_t i) const {
    auto &d = docs[i];
    auto &l = db.locations.at(d.id);
    return Json{{"id", d.id},
                {"title", d.title},
                {"links", d.links},
                {"saved", owner && d.saved},
                {"rank", db.rank[i]},
                {"words", l.words},
                {"filename", owner ? l.filename : ""}};
  }

  Json compare(const Query &q) const {
    auto indexed = search(db, q, 0, 24, false);
    auto start = Clock::now();
    auto count = db.scan([&](const std::string &text) {
      uint64_t mask = 0;
      for (auto &word : tokens(text)) {
        auto it = std::find(q.words.begin(), q.words.end(), word);
        if (it != q.words.end()) {
          mask |= 1ull << (it - q.words.begin());
        }
      }
      return q.accepts(mask);
    });
    double duration = ms(start);
    if (count != indexed.total) {
      throw std::runtime_error("Index and scan disagree");
    }
    return {{"indexed", indexed.totalMs}, {"linear", duration}, {"count", count}};
  }

  Json results(const std::string &text, bool matchAll, size_t offset, size_t limit,
               bool includeDetails) const {
    Json result = Json::array();
    auto t = Clock::now();
    Query q(text, matchAll);
    double parse = ms(t);
    auto report = search(db, q, offset, limit);
    for (auto hit : report.hits) {
      auto item = summary(hit.index);
      auto id = docs[hit.index].id;
      item["score"] = hit.score;
      if (includeDetails) {
        auto text = db.body(id);
        item["body"] = preview(text, q);
        item["factor"] = linkFactor(docs.size(), db.rank[hit.index]);
        item["details"] = explain(q, id);
      }
      result.push_back(std::move(item));
    }
    if (!includeDetails) {
      return result;
    }
    return {{"items", result},
            {"total", report.total},
            {"size", docs.size()},
            {"stats",
             {{"ms", parse + report.totalMs},
              {"parse", parse},
              {"graph", report.graphMs},
              {"lookup", report.lookupMs},
              {"ranking", report.rankMs},
              {"terms", q.words},
              {"counts", report.frequencies},
              {"visited", report.visited},
              {"checked", report.candidates},
              {"cached", report.cached},
              {"bytes", db.indexBytes()},
              {"miss", report.miss},
              {"fix", report.fix}}}};
  }

  Json document(Id id) const {
    auto i = db.pos(id);
    auto item = summary(i);
    item["body"] = db.body(id);
    auto refs = Json::array();
    for (auto link : docs[i].links) {
      refs.push_back(summary(db.pos(link)));
    }
    auto back = Json::array();
    for (size_t j = 0; j < docs.size() && back.size() < 100; j++) {
      if (std::find(docs[j].links.begin(), docs[j].links.end(), id) != docs[j].links.end()) {
        back.push_back(summary(j));
      }
    }
    auto similar = Json::array();
    for (auto link : related(db, docs[i])) {
      similar.push_back(summary(db.pos(link)));
    }
    item["outgoing"] = refs;
    item["incoming"] = back;
    item["related"] = similar;

    return item;
  }

  Json library(std::string filter, const std::string &sort, bool saved, size_t offset,
               size_t limit, bool paged) const {
    Json result = Json::array();
    auto lower = [](std::string s) {
      for (char &c : s) {
        if (c >= 'A' && c <= 'Z') {
          c += 32;
        }
      }
      return s;
    };
    filter = lower(filter);

    std::vector<size_t> rows;
    for (size_t i = docs.size(); i > 0; --i) {
      auto &d = docs[i - 1];
      if (saved && !d.saved) {
        continue;
      }
      if (!filter.empty() && lower(d.title).find(filter) == std::string::npos &&
          std::to_string(d.id) != filter) {
        continue;
      }
      rows.push_back(i - 1);
    }
    if (sort == "title" || sort == "rank") {
      std::stable_sort(rows.begin(), rows.end(), [&](auto i, auto j) {
        return sort == "title" ? docs[i].title < docs[j].title : db.rank[i] > db.rank[j];
      });
    }
    for (size_t i = offset; i < rows.size() && i < offset + limit; i++) {
      result.push_back(summary(rows[i]));
    }
    if (paged) {
      return {{"items", result}, {"total", rows.size()}, {"size", docs.size()}};
    } else {
      return result;
    }
  }
};
} // namespace seek
