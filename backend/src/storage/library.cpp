#include "models/document.hpp"
#include <algorithm>
#include <fstream>
#include <set>
#include <stdexcept>

namespace seek {
namespace fs = std::filesystem;

size_t Library::index(Id id) const {
  for (size_t i = 0; i < docs.size(); i++) {
    if (docs[i].id == id) {
      return i;
    }
  }
  throw std::out_of_range("Document not found");
}

void Library::erase(Id id) {
  docs.erase(docs.begin() + index(id));
  for (auto &d : docs) {
    d.links.erase(std::remove(d.links.begin(), d.links.end(), id), d.links.end());
  }
}

void Library::validate() const {
  if (!next || docs.size() > 1000) {
    throw std::invalid_argument("The library can hold 1,000 documents.");
  }
  std::set<Id> ids;
  size_t bytes = 0;
  for (auto &d : docs) {
    if (!d.id || d.id >= next || !ids.insert(d.id).second) {
      throw std::invalid_argument("Invalid document identifier.");
    }
    for (auto s : {&d.title, &d.body}) {
      if (s->find_first_not_of(" \t\r\n") == std::string::npos ||
          s->find('\0') != std::string::npos) {
        throw std::invalid_argument("Enter a title and plain text.");
      }
    }
    if (d.title.size() > 240 || d.body.size() > 100000) {
      throw std::invalid_argument(
          "Use up to 240 bytes for the title and 100,000 for the text.");
    }
    bytes += d.body.size() + d.title.size();
  }
  if (bytes > 4000000) {
    throw std::invalid_argument("Library text exceeds 4 MB.");
  }
  for (auto &d : docs) {
    std::set<Id> seen;
    for (auto target : d.links) {
      if (target == d.id || !ids.count(target) || !seen.insert(target).second) {
        throw std::invalid_argument("Invalid or repeated link.");
      }
    }
  }
}

// Little-endian, length-prefixed fields. Publish only after the full write
// succeeds.
void save(const Library &lib, const fs::path &path) {
  lib.validate();
  if (path.has_parent_path()) {
    fs::create_directories(path.parent_path());
  }
  auto temp = path;
  temp += ".tmp";
  std::ofstream stream;
  stream.exceptions(std::ios::badbit | std::ios::failbit);
  stream.open(temp, std::ios::binary | std::ios::trunc);
  auto number = [&](Id n) {
    for (int i = 0; i < 4; ++i) {
      stream.put(char((n >> (8 * i)) & 255));
    }
  };
  stream.write("SEEK01", 6);
  number(lib.next);
  number(lib.docs.size());
  for (auto &d : lib.docs) {
    number(d.id);
    number(d.saved);
    for (auto s : {&d.title, &d.body}) {
      number(s->size());
      stream.write(s->data(), s->size());
    }
    number(d.links.size());
    for (Id id : d.links) {
      number(id);
    }
  }
  stream.close();
  fs::rename(temp, path);
}

Library load(const fs::path &path) {
  std::ifstream stream;
  stream.exceptions(std::ios::badbit | std::ios::failbit);
  stream.open(path, std::ios::binary);
  auto number = [&](Id limit = UINT32_MAX) {
    Id n = 0;
    for (int i = 0; i < 4; ++i) {
      n |= Id(stream.get()) << (8 * i);
    }
    if (n > limit) {
      throw std::runtime_error("Invalid field in library");
    }
    return n;
  };
  char header[6];
  stream.read(header, 6);
  if (std::string(header, 6) != "SEEK01") {
    throw std::runtime_error("Unknown library format");
  }
  Library lib;
  lib.next = number();
  lib.docs.resize(number(1000));
  for (auto &d : lib.docs) {
    d.id = number();
    d.saved = number(1);
    for (auto s : {&d.title, &d.body}) {
      s->resize(number(s == &d.title ? 240 : 100000));
      stream.read(s->data(), s->size());
    }
    d.links.resize(number(1000));
    for (auto &id : d.links) {
      id = number();
    }
  }
  if (stream.peek() != EOF) {
    throw std::runtime_error("Unexpected data in library");
  }
  lib.validate();
  return lib;
}
} // namespace seek
