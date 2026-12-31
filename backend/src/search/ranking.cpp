#include "search/query.hpp"

namespace seek {
std::string correction(Catalog &db, const std::string &word) {
  if (word.size() < 3 || word.size() > 32 ||
      word.find_first_not_of("abcdefghijklmnopqrstuvwxyz") != std::string::npos) {
    return {};
  }
  // Try one deletion, transposition, replacement or insertion. Trie membership
  // avoids a dictionary scan. Prefer the most frequent live candidate.
  std::string best;
  size_t freq = 0;
  auto check = [&](const std::string &candidate) {
    if (!db.trie.contains(candidate)) {
      return;
    }
    auto count = db.lookup(candidate).size();
    if (count > freq) {
      best = candidate;
      freq = count;
    }
  };
  for (size_t i = 0; i <= word.size(); i++) {
    auto w = word;
    if (i < word.size()) {
      check(w.erase(i, 1));
    }
    if (i + 1 < word.size()) {
      w = word;
      std::swap(w[i], w[i + 1]);
      check(w);
    }
    for (char c = 'a'; c <= 'z'; c++) {
      w = word;
      check(w.insert(i, 1, c));
      if (i < word.size()) {
        w = word;
        w[i] = c;
        check(w);
      }
    }
  }
  return best;
}

double linkFactor(size_t documents, double pageRank) {
  return 1.0 + 0.3 * documents * pageRank;
}

double contribution(size_t n, size_t freq, Id weight) {
  return (1 + std::log((n + 1.0) / (freq + 1.0))) * (1 + std::log(double(weight)));
}

Report search(Catalog &db, const Query &query, size_t offset, size_t limit, bool correct) {
  auto start = Clock::now();
  Report report;
  auto n = db.lib.docs.size();
  db.network();
  report.graphMs = ms(start);
  auto begin = Clock::now();
  // Each bit records a query term found in that document.
  std::vector<uint64_t> masks(n);
  std::vector<double> scores(n);
  std::vector<size_t> touched;
  for (size_t i = 0; i < query.words.size(); ++i) {
    auto before = db.cacheHits;
    const auto &list = db.lookup(query.words[i]);
    report.cached += db.cacheHits - before;
    report.frequencies.push_back(list.size());
    report.visited += list.size();
    if (list.empty() && correct && report.fix.empty()) {
      report.miss = query.words[i];
      report.fix = correction(db, report.miss);
    }
    for (auto p : list) {
      auto j = db.pos(p.id);
      if (!masks[j] && !query.matchesWithoutTerms) {
        touched.push_back(j);
      }
      masks[j] |= 1ull << i;
      if (query.contributes(i)) {
        scores[j] += contribution(n, list.size(), p.weight);
      }
    }
  }
  report.lookupMs = ms(begin);
  begin = Clock::now();
  MaxHeap<Hit> heap;
  auto visit = [&](size_t i) {
    ++report.candidates;
    if (query.accepts(masks[i])) {
      ++report.total;
      heap.push({i, scores[i] * (linkFactor(n, db.rank[i]))});
    }
  };
  // A query like NOT graph can also match documents outside the posting lists.
  if (query.matchesWithoutTerms) {
    for (size_t i = 0; i < n; i++) {
      visit(i);
    }
  } else {
    for (auto i : touched) {
      visit(i);
    }
  }
  for (size_t i = 0; !heap.empty() && i < offset + limit; i++) {
    auto hit = heap.pop();
    if (i >= offset) {
      report.hits.push_back(hit);
    }
  }
  report.rankMs = ms(begin);
  report.totalMs = ms(start);
  return report;
}

std::vector<Id> related(Catalog &db, const Document &d) {
  std::string query;
  for (auto &word : tokens(d.title)) {
    if (word.size() < 3 || word == "the" || word == "and" || word == "for" || word == "how" ||
        word == "with") {
      continue;
    }
    query += word + " ";
    if (query.size() > 100) {
      break;
    }
  }
  if (query.empty()) {
    return {};
  }
  auto report = search(db, Query(query, false), 0, 8, false);
  std::vector<Id> links;
  for (auto hit : report.hits) {
    auto id = db.lib.docs[hit.index].id;
    if (id != d.id && std::find(d.links.begin(), d.links.end(), id) == d.links.end()) {
      links.push_back(id);
    }
    if (links.size() == 3) {
      break;
    }
  }
  return links;
}
} // namespace seek
