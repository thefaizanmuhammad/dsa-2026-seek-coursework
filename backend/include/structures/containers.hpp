#pragma once
#include <cstddef>
#include <functional>
#include <memory>
#include <stdexcept>
#include <string>
#include <utility>

namespace seek {
// Dense, move-only storage. Growth invalidates pointers to elements.
template <class T> class Array {
  std::unique_ptr<T[]> data;
  size_t used = 0, capacity = 0;

public:
  Array() = default;

  explicit Array(size_t n) : data(new T[n]{}), used(n), capacity(n) {}

  size_t size() const { return used; }

  T &operator[](size_t i) { return data[i]; }

  const T &operator[](size_t i) const { return data[i]; }

  T *begin() { return data.get(); }

  T *end() { return begin() + used; }

  const T *begin() const { return data.get(); }

  const T *end() const { return begin() + used; }

  void push(T value) {
    if (used == capacity) {
      size_t next = capacity ? 2 * capacity : 4;
      auto fresh = std::make_unique<T[]>(next);
      for (size_t i = 0; i < used; ++i) {
        fresh[i] = std::move(data[i]);
      }
      data = std::move(fresh);
      capacity = next;
    }
    data[used++] = std::move(value);
  }

  T pop() {
    if (!used) {
      throw std::out_of_range("Empty array");
    }
    return std::move(data[--used]);
  }
};

// Linked FIFO for graph traversal.
template <class T> class Queue {
  struct Node {
    T value;
    std::unique_ptr<Node> next;
  };

  std::unique_ptr<Node> head;
  Node *tail = nullptr;

public:
  bool empty() const { return !head; }

  void push(T item) {
    auto n = std::make_unique<Node>(Node{item, nullptr});
    auto ptr = n.get();
    if (tail) {
      tail->next = std::move(n);
    } else {
      head = std::move(n);
    }
    tail = ptr;
  }

  T pop() {
    if (empty()) {
      throw std::out_of_range("Empty queue");
    }
    auto old = std::move(head);
    head = std::move(old->next);
    if (!head) {
      tail = nullptr;
    }
    return old->value;
  }
};

// Separate chaining, with one growable bucket per hash slot.
template <class V> class Table {
  struct Entry {
    std::string key;
    V value;
  };

  Array<Array<Entry>> slots{32};
  size_t count = 0;

  size_t bucketIndex(const std::string &key) const {
    return std::hash<std::string>{}(key) % slots.size();
  }

  void grow() {
    auto old = std::move(slots);
    slots = Array<Array<Entry>>(old.size() * 2);
    count = 0;
    for (auto &chain : old) {
      for (auto &e : chain) {
        (*this)[e.key] = std::move(e.value);
      }
    }
  }

public:
  const V *find(const std::string &k) const {
    for (const auto &e : slots[bucketIndex(k)]) {
      if (e.key == k) {
        return &e.value;
      }
    }
    return nullptr;
  }

  V &operator[](const std::string &k) {
    if (count >= slots.size()) {
      grow();
    }
    auto &b = slots[bucketIndex(k)];
    for (auto &e : b) {
      if (e.key == k) {
        return e.value;
      }
    }
    b.push(Entry{k, V()});
    ++count;
    return b[b.size() - 1].value;
  }
};

template <class T> class MaxHeap {
  Array<T> items;

public:
  bool empty() const { return !items.size(); }

  void push(T item) {
    auto i = items.size();
    items.push(item);
    while (i && items[(i - 1) / 2] < items[i]) {
      std::swap(items[i], items[(i - 1) / 2]);
      i = (i - 1) / 2;
    }
  }

  T pop() {
    if (empty()) {
      throw std::out_of_range("Empty heap");
    }
    T best = items[0], last = items.pop();
    if (!empty()) {
      items[0] = last;
      size_t i = 0;
      while (i * 2 + 1 < items.size()) {
        size_t child = 2 * i + 1;
        if (child + 1 < items.size() && items[child] < items[child + 1]) {
          ++child;
        }
        if (!(items[i] < items[child])) {
          break;
        }
        std::swap(items[i], items[child]);
        i = child;
      }
    }
    return best;
  }
};
} // namespace seek
