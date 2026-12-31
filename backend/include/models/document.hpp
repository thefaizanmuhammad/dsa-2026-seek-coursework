#pragma once
#include <cstdint>
#include <filesystem>
#include <string>
#include <vector>

namespace seek {
using Id = uint32_t;

struct Document {
  Id id;
  std::string title, body;
  std::vector<Id> links;
  bool saved = false;
};

struct Library {
  Id next = 1;
  std::vector<Document> docs;
  size_t index(Id id) const;
  void validate() const;
  void erase(Id id);
};

Library sample();
Library load(const std::filesystem::path &path);
void save(const Library &, const std::filesystem::path &path);
} // namespace seek
