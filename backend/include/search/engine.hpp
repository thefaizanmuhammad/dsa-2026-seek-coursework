#pragma once
#include "algorithms/graph.hpp"
#include "structures/trie.hpp"
#include <algorithm>
#include <cmath>

namespace seek {
inline std::vector<std::string> tokens(const std::string &text) {
  std::vector<std::string> words;
  std::string token;
  auto emit = [&] {
    if (!token.empty() && token.size() <= 64) {
      words.push_back(token);
    }
    token.clear();
  };
  for (unsigned char c : text) {
    if (c >= 'A' && c <= 'Z') {
      token += char(c + 32);
    } else if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c >= 128) {
      token += char(c);
    } else {
      emit();
    }
  }
  emit();
  return words;
}

struct Hit {
  size_t index;
  double score;

  bool operator<(const Hit &other) const {
    return score == other.score ? index < other.index : score < other.score;
  }
};
} // namespace seek
