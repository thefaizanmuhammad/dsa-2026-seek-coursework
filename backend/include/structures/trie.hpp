#pragma once
#include "containers.hpp"
#include <vector>

namespace seek {
class Trie {
  struct Edge {
    char letter;
    size_t to;
  };

  struct Node {
    Array<Edge> edges;
    bool word = false;
  };

  Array<Node> nodes{1};

  size_t child(size_t i, char c) const {
    for (auto e : nodes[i].edges) {
      if (e.letter == c) {
        return e.to;
      }
    }
    return 0;
  }

public:
  void insert(const std::string &word) {
    size_t i = 0;
    for (char c : word) {
      auto next = child(i, c);
      if (!next) {
        next = nodes.size();
        nodes[i].edges.push({c, next});
        nodes.push(Node());
      }
      i = next;
    }
    nodes[i].word = true;
  }

  bool contains(const std::string &key) const {
    size_t i = 0;
    for (char c : key) {
      i = child(i, c);
      if (!i) {
        return false;
      }
    }
    return nodes[i].word;
  }

  std::vector<std::string> complete(std::string prefix, size_t limit = 6) const {
    size_t i = 0;
    for (char c : prefix) {
      i = child(i, c);
      if (!i) {
        return {};
      }
    }

    struct Path {
      size_t node;
      std::string text;
    };

    Array<Path> stack;
    stack.push({i, prefix});
    std::vector<std::string> out;
    while (stack.size() && out.size() < limit) {
      auto p = stack.pop();
      if (nodes[p.node].word) {
        out.push_back(p.text);
      }
      for (auto edge : nodes[p.node].edges) {
        stack.push({edge.to, p.text + edge.letter});
      }
    }
    return out;
  }
};
} // namespace seek
