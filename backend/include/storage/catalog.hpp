#pragma once
#include "search/engine.hpp"
#include <array>
#include <chrono>
#include <cstdio>
#include <fstream>
#include <list>
#ifdef _WIN32
#include <share.h>
#else
#include <sys/file.h>
#endif
#include <set>
#include <sstream>
#include <unordered_map>

namespace seek {
namespace fs = std::filesystem;
using U64 = uint64_t;
using Clock = std::chrono::steady_clock;

inline double ms(Clock::time_point t) {
  return std::chrono::duration<double, std::milli>(Clock::now() - t).count();
}

// Unsigned variable-length integers. Each number ends with a byte below 128.
inline void put(std::ostream &out, U64 v) {
  while (v >= 128) {
    out.put(char((v & 127) | 128));
    v >>= 7;
  }
  out.put(char(v));
}

inline U64 get(std::istream &in, U64 max = UINT64_MAX) {
  U64 v = 0;
  for (int shift = 0; shift <= 63; shift += 7) {
    int c = in.get();
    if (c < 0 || (shift == 63 && c > 1)) {
      break;
    }
    v |= U64(c & 127) << shift;
    if (c < 128) {
      if (v <= max) {
        return v;
      }
      break;
    }
  }
  throw std::runtime_error("Invalid SEEK integer");
}

inline void writeString(std::ostream &out, const std::string &s) {
  put(out, s.size());
  out.write(s.data(), s.size());
}

inline std::string bytes(std::istream &in, size_t size) {
  std::string s(size, '\0');
  if (!in.read(s.data(), size)) {
    throw std::runtime_error("Incomplete SEEK record");
  }
  return s;
}

inline std::string readString(std::istream &in, size_t limit) {
  return bytes(in, get(in, limit));
}

struct Location {
  Id revision = 0, words = 0;
  U64 offset = 0, length = 0;
  std::string original, filename;
};

struct Block {
  U64 offset;
  Id length;
};

struct Posting {
  Id id, weight;
};

struct Upload {
  std::string name, content;
};

class Catalog {
  std::unique_ptr<FILE, decltype(&std::fclose)> lease{nullptr, &std::fclose};
  fs::path root;
  std::array<fs::path, 4> files;
  std::array<U64, 4> ends{};
  std::vector<Id> versions{0};
  std::unordered_map<Id, size_t> positions;
  Table<std::vector<Block>> dictionary;

  struct Cached {
    std::vector<Posting> list;
    std::list<std::string>::iterator it;
  };

  std::list<std::string> order;
  std::unordered_map<std::string, Cached> cache;
  size_t cachedCount = 0;
  std::unique_ptr<Graph> graph;
  bool healthy = true;

  fs::path shard(Id rev) const {
    return root / "documents" / ("text-" + std::to_string((rev - 1) / 1000) + ".pack");
  }

  void apply(std::istream &meta, std::istream &edges) {
    auto action = meta.get();
    Id id = get(meta, UINT32_MAX - 1);
    if (!id) {
      throw std::runtime_error("Bad document ID");
    }
    if (action == 'N') {
      lib.next = std::max(lib.next, id);
      return;
    }
    if (action == 'S') {
      lib.docs[pos(id)].saved = get(meta, 1);
      return;
    }
    graph.reset();
    if (action == 'D') {
      auto i = pos(id);
      lib.erase(id);
      locations.erase(id);
      positions.erase(id);
      for (; i < lib.docs.size(); i++) {
        positions[lib.docs[i].id] = i;
      }
      return;
    }
    if (action != 'W') {
      throw std::runtime_error("Bad metadata entry");
    }
    Document d{id, readString(meta, 240), {}, {}, bool(get(meta, 1))};
    Location loc;
    loc.revision = versions.size();
    loc.words = get(meta, 2000000);
    loc.offset = get(meta);
    loc.length = get(meta, 2000000);
    loc.original = readString(meta, 64);
    loc.filename = readString(meta, 255);
    if (loc.original.find_first_not_of("0123456789.txtmdpdfocx") != std::string::npos ||
        loc.original == ".." || loc.original == ".") {
      throw std::runtime_error("Invalid original path");
    }
    d.links.resize(get(edges, 1000));
    for (auto &link : d.links) {
      link = get(edges, UINT32_MAX);
    }
    versions.push_back(id);
    locations[id] = loc;
    if (!positions.count(id)) {
      positions[id] = lib.docs.size();
      lib.docs.push_back(std::move(d));
    } else {
      lib.docs[pos(id)] = std::move(d);
    }
    lib.next = std::max(lib.next, id + 1);
  }

  void addTerms(std::istream &terms, U64 &cursor) {
    while (terms.peek() != EOF) {
      auto key = readString(terms, 64);
      Id length = get(terms, UINT32_MAX);
      auto &list = dictionary[key];
      if (list.empty()) {
        trie.insert(key);
      }
      list.push_back({cursor, length});
      cursor += length;
    }
  }

  void publish(const std::array<std::string, 4> &data) {
    auto next = ends;
    for (size_t i = 0; i < 4; ++i) {
      if (fs::exists(files[i]) && fs::file_size(files[i]) != ends[i]) {
        if (fs::file_size(files[i]) < ends[i]) {
          throw std::runtime_error("Storage truncated");
        }
        fs::resize_file(files[i], ends[i]); // discard an unpublished tail
      }
      if (!fs::exists(files[i]) && ends[i]) {
        throw std::runtime_error("Missing index");
      }
      std::ofstream out(files[i], std::ios::binary | std::ios::app);
      out.exceptions(std::ios::failbit | std::ios::badbit);
      out.write(data[i].data(), data[i].size());
      out.close();
      next[i] += data[i].size();
    }
    auto temp = root / "settings.tmp";
    std::ofstream out(temp, std::ios::binary);
    out.exceptions(std::ios::failbit | std::ios::badbit);
    out << "SEEK02";
    for (auto n : next) {
      put(out, n);
    }
    out.close();
    fs::rename(temp, root / "settings.bin");
    healthy = false;
    std::istringstream meta(data[0]), terms(data[1]), edges(data[3]);
    while (meta.peek() != EOF) {
      apply(meta, edges);
    }
    U64 cursor = ends[2];
    addTerms(terms, cursor);
    ends = next;
    if (!data[3].empty() || data[0][0] == 'D') {
      cache.clear();
      order.clear();
      cachedCount = 0;
    }
    healthy = true;
  }

public:
  Library lib;
  Trie trie;
  std::unordered_map<Id, Location> locations;
  Array<double> rank;
  size_t cacheHits = 0;

  explicit Catalog(fs::path path, fs::path legacy = {}, bool empty = false)
      : root(path), files{root / "metadata.bin", root / "indexes/autocomplete.idx",
                          root / "indexes/inverted.idx", root / "indexes/graph.idx"} {
    fs::create_directories(root / "documents");
    fs::create_directories(root / "indexes");
    const auto lockPath = root / "library.lock";
#ifdef _WIN32
    lease.reset(_wfsopen(lockPath.c_str(), L"ab", _SH_DENYRW));
    if (!lease)
#else
    lease.reset(std::fopen(lockPath.c_str(), "ab"));
    if (!lease || flock(fileno(lease.get()), LOCK_EX | LOCK_NB))
#endif
      throw std::runtime_error(
          "Cannot lock this library. Close any other SEEK server using it.");
    if (!fs::exists(root / "settings.bin")) {
      for (auto &f : files) {
        if (fs::exists(f) && fs::file_size(f)) {
          throw std::runtime_error("Missing settings.bin. Restore a consistent backup.");
        }
      }
      auto source = fs::exists(legacy) ? load(legacy) : empty ? Library{} : sample();
      write(source.docs, {}, source.next);
      return;
    }
    std::ifstream in(root / "settings.bin", std::ios::binary);
    if (bytes(in, 6) != "SEEK02") {
      throw std::runtime_error("Unknown storage version");
    }
    for (size_t i = 0; i < 4; ++i) {
      ends[i] = get(in);
      if (fs::file_size(files[i]) < ends[i]) {
        throw std::runtime_error("Truncated catalog");
      }
    }
    std::ifstream meta(files[0], std::ios::binary), terms(files[1], std::ios::binary),
        edges(files[3], std::ios::binary);
    std::istringstream t(bytes(terms, ends[1]));
    U64 cursor = 0;
    addTerms(t, cursor);
    if (cursor != ends[2]) {
      throw std::runtime_error("Invalid index length");
    }
    while (U64(meta.tellg()) < ends[0]) {
      apply(meta, edges);
    }
    if (U64(meta.tellg()) != ends[0] || U64(edges.tellg()) != ends[3]) {
      throw std::runtime_error("Invalid metadata length");
    }
  }

  bool ready() const { return healthy; }

  // Sequential reference implementation for the opt-in comparison, using
  // the same tokenizer and Boolean rules but no index or ranking.
  template <class Predicate> size_t scan(Predicate matches) const {
    U64 volume = 0;
    for (auto &pair : locations) {
      volume += pair.second.length;
    }
    if (volume > 256000000) {
      throw std::invalid_argument("Full scan is limited to 256 MB of live "
                                  "text. Indexed search remains available.");
    }
    std::ifstream in;
    size_t hits = 0;
    Id last = UINT32_MAX;
    U64 cursor = 0;
    for (auto &doc : lib.docs) {
      auto &l = locations.at(doc.id);
      auto part = (l.revision - 1) / 1000;
      if (last != part) {
        in = std::ifstream(shard(l.revision), std::ios::binary);
        cursor = 0;
        last = part;
      }
      if (cursor != l.offset) {
        in.seekg(l.offset);
      }
      hits += matches(doc.title + " " + bytes(in, l.length));
      cursor = l.offset + l.length;
    }
    return hits;
  }

  size_t pos(Id id) const { return positions.at(id); }

  Graph &network() {
    if (!graph) {
      auto g = std::make_unique<Graph>(lib);
      rank = g->ranks();
      graph = std::move(g);
    }
    return *graph;
  }

  U64 indexBytes() const { return ends[1] + ends[2] + ends[3]; }

  std::string body(Id id) const {
    auto &l = locations.at(id);
    std::ifstream in(shard(l.revision), std::ios::binary);
    in.seekg(l.offset);
    return bytes(in, l.length);
  }

  fs::path original(Id id) const {
    auto &loc = locations.at(id);
    if (loc.original.empty()) {
      throw std::out_of_range("No attachment");
    }
    return root / "documents" / loc.original;
  }

  void bookmark(Id id, bool value) {
    pos(id);
    std::ostringstream m;
    m.put('S');
    put(m, id);
    put(m, value);
    publish({m.str(), {}, {}, {}});
  }

  void erase(Id id) {
    pos(id);
    auto old = locations.at(id).original;
    std::ostringstream m;
    m.put('D');
    put(m, id);
    publish({m.str(), {}, {}, {}});
    if (!old.empty()) {
      std::error_code ec;
      fs::remove(root / "documents" / old, ec);
    }
  }

  // A batch is one transaction. Revision numbers, unlike document IDs, only
  // increase. This keeps posting gaps positive even after an edit.
  void write(const std::vector<Document> &docs, const Upload &upload = {}, Id nextId = 0) {
    std::set<Id> ids;
    size_t added = 0;
    for (auto &d : docs) {
      if (!d.id || d.id == UINT32_MAX || !ids.insert(d.id).second) {
        throw std::invalid_argument("Invalid ID");
      }
      added += !positions.count(d.id);
      if (d.title.size() > 240 || d.body.size() > 2000000 || d.links.size() > 1000) {
        throw std::invalid_argument(
            "Limit: 240 title bytes, 2 MB text and 1,000 links per document.");
      }
      for (auto s : {&d.title, &d.body}) {
        if (s->find_first_not_of(" \t\n\r") == std::string::npos ||
            s->find('\0') != std::string::npos) {
          throw std::invalid_argument("Enter a title and readable text.");
        }
      }
    }
    if (lib.docs.size() + added > 100000 || versions.size() + docs.size() >= UINT32_MAX) {
      throw std::invalid_argument("Library capacity reached.");
    }
    for (auto &d : docs) {
      std::set<Id> seen;
      for (auto id : d.links) {
        if (id == d.id || (!positions.count(id) && !ids.count(id)) || !seen.insert(id).second) {
          throw std::invalid_argument("Invalid or repeated link.");
        }
      }
    }
    std::ostringstream meta, terms, postings, edges;
    if (nextId) {
      meta.put('N');
      put(meta, nextId);
    }
    std::unordered_map<std::string, std::vector<Posting>> batch;
    Id rev = versions.size();
    std::ofstream pack;
    pack.exceptions(std::ios::failbit | std::ios::badbit);
    std::string previous;
    for (auto &d : docs) {
      auto bodyTerms = tokens(d.body);
      auto collect = [&](const std::string &word, Id weight) {
        auto &ps = batch[word];
        if (ps.empty() || ps.back().id != rev) {
          ps.push_back({rev, 0});
        }
        ps.back().weight += weight;
      };
      for (auto &w : tokens(d.title)) {
        collect(w, 5);
      }
      for (auto &w : bodyTerms) {
        collect(w, 1);
      }
      if (!pack.is_open() || (rev - 1) % 1000 == 0) {
        if (pack.is_open()) {
          pack.close();
        }
        pack.open(shard(rev), std::ios::binary | std::ios::app);
        pack.seekp(0, std::ios::end);
      }
      meta.put('W');
      put(meta, d.id);
      writeString(meta, d.title);
      put(meta, d.saved);
      put(meta, bodyTerms.size());
      put(meta, pack.tellp());
      put(meta, d.body.size());
      pack.write(d.body.data(), d.body.size());
      Location loc;
      if (locations.count(d.id)) {
        loc = locations.at(d.id);
      }
      if (!upload.name.empty()) {
        auto ext = fs::path(upload.name).extension().string();
        for (auto &c : ext) {
          c = char(std::tolower((unsigned char)c));
        }
        if (docs.size() != 1 || upload.name.size() > 255 ||
            upload.name.find_first_of("/\\\r\n\"") != std::string::npos ||
            upload.content.empty() || upload.content.size() > 20000000 ||
            (ext != ".pdf" && ext != ".docx" && ext != ".txt" && ext != ".md")) {
          throw std::invalid_argument("Invalid attachment.");
        }
        previous = loc.original;
        loc.original = std::to_string(rev) + ext;
        loc.filename = upload.name;
        std::ofstream file(root / "documents" / loc.original, std::ios::binary);
        file.exceptions(std::ios::failbit | std::ios::badbit);
        file.write(upload.content.data(), upload.content.size());
        file.close();
      }
      writeString(meta, loc.original);
      writeString(meta, loc.filename);
      put(edges, d.links.size());
      for (auto link : d.links) {
        put(edges, link);
      }
      ++rev;
    }
    if (pack.is_open()) {
      pack.close();
    }
    for (auto &[key, list] : batch) {
      auto start = postings.tellp();
      Id last = 0;
      for (auto p : list) {
        put(postings, p.id - last);
        put(postings, p.weight);
        last = p.id;
      }
      writeString(terms, key);
      put(terms, postings.tellp() - start);
    }
    publish({meta.str(), terms.str(), postings.str(), edges.str()});
    if (!previous.empty()) {
      std::error_code ec;
      fs::remove(root / "documents" / previous, ec);
    }
  }

  // Decode only the requested word. The LRU is capped by both keys and
  // postings.
  const std::vector<Posting> &lookup(const std::string &word) {
    auto it = cache.find(word);
    if (it != cache.end()) {
      ++cacheHits;
      order.splice(order.begin(), order, it->second.it);
      return it->second.list;
    }
    std::vector<Posting> result;
    auto blocks = dictionary.find(word);
    if (blocks) {
      std::ifstream in(files[2], std::ios::binary);
      for (auto block : *blocks) {
        in.seekg(block.offset);
        std::istringstream s(bytes(in, block.length));
        Id rev = 0;
        while (s.peek() != EOF) {
          rev += get(s, UINT32_MAX);
          Id weight = get(s, UINT32_MAX);
          auto id = versions.at(rev);
          auto loc = locations.find(id);
          if (loc != locations.end() && loc->second.revision == rev) {
            result.push_back({id, weight});
          }
        }
      }
    }
    if (!std::is_sorted(result.begin(), result.end(),
                        [](auto a, auto b) { return a.id < b.id; })) {
      std::sort(result.begin(), result.end(), [](auto a, auto b) { return a.id < b.id; });
    }
    cachedCount += result.size();
    while (!order.empty() && (order.size() >= 256 || cachedCount > 1000000)) {
      cachedCount -= cache.at(order.back()).list.size();
      cache.erase(order.back());
      order.pop_back();
    }
    order.push_front(word);
    return cache.emplace(word, Cached{std::move(result), order.begin()}).first->second.list;
  }
};
} // namespace seek
