#pragma once
#include "models/document.hpp"
#include "structures/containers.hpp"
#include <stdexcept>

namespace seek {
class Graph {
  Array<Array<size_t>> edges;

public:
  explicit Graph(const Library &library) : edges(library.docs.size()) {
    // IDs stay fixed after deletion, but positions in the document array move.
    Table<size_t> indexById;
    for (size_t i = 0; i < edges.size(); ++i) {
      indexById[std::to_string(library.docs[i].id)] = i;
    }
    for (size_t i = 0; i < edges.size(); ++i) {
      for (Id id : library.docs[i].links) {
        auto target = indexById.find(std::to_string(id));
        if (!target) {
          throw std::invalid_argument("Missing link target");
        }
        edges[i].push(*target);
      }
    }
  }

  Array<double> ranks() const {
    constexpr double damping = 0.85;
    constexpr int iterations = 40;
    const size_t count = edges.size();
    Array<double> rank(count);
    if (count == 0) {
      return rank;
    }
    for (double &value : rank) {
      value = 1.0 / count;
    }
    for (int round = 0; round < iterations; ++round) {
      Array<double> next(count);
      double unlinkedRank = 0;
      for (size_t page = 0; page < count; ++page) {
        const auto &links = edges[page];
        if (links.size() == 0) {
          unlinkedRank += rank[page];
          continue;
        }
        const double share = damping * rank[page] / links.size();
        for (auto target : links) {
          next[target] += share;
        }
      }
      // Random jumps and pages without links distribute their weight equally.
      const double base = (1.0 - damping + damping * unlinkedRank) / count;
      for (double &value : next) {
        value += base;
      }
      rank = std::move(next);
    }
    return rank;
  }

  std::vector<Id> path(const Library &library, size_t start, size_t goal) const {
    const size_t unseen = edges.size();
    if (start >= unseen || goal >= unseen) {
      throw std::out_of_range("Invalid graph vertex");
    }
    Array<size_t> parent(edges.size());
    for (auto &value : parent) {
      value = unseen;
    }
    Queue<size_t> pending;
    parent[start] = start;
    pending.push(start);

    // BFS visits vertices by distance. The first parent gives a shortest path.
    while (!pending.empty()) {
      auto current = pending.pop();
      if (current == goal) {
        break;
      }
      for (auto neighbor : edges[current]) {
        if (parent[neighbor] != unseen) {
          continue;
        }
        parent[neighbor] = current;
        pending.push(neighbor);
      }
    }
    if (parent[goal] == unseen) {
      return {};
    }

    Array<Id> reversePath;
    for (auto i = goal; i != start; i = parent[i]) {
      reversePath.push(library.docs[i].id);
    }
    std::vector<Id> result{library.docs[start].id};
    while (reversePath.size()) {
      result.push_back(reversePath.pop());
    }
    return result;
  }
};
} // namespace seek
