#include "search/query.hpp"
#include <fstream>
#include <iostream>
using namespace seek;
#define CHECK(x)                                                                               \
  do {                                                                                         \
    if (!(x))                                                                                  \
      throw std::runtime_error(#x);                                                            \
  } while (0)

template <typename F> void rejects(F f) {
  try {
    f();
  } catch (const std::exception &) {
    return;
  }
  throw std::runtime_error("Expected failure");
}
int main() try {
  Table<int> map;
  MaxHeap<int> heap;
  Queue<int> queue;
  for (int i = 0; i < 300; i++) {
    map[std::to_string(i)] = i;
    heap.push(i);
    queue.push(i);
  }
  for (int i = 0; i < 300; i++) {
    CHECK(*map.find(std::to_string(i)) == i);
    CHECK(queue.pop() == i);
    CHECK(heap.pop() == 299 - i);
  }
  CHECK(queue.empty() && heap.empty() && !map.find("missing"));
  rejects([&] { heap.pop(); });
  rejects([&] { queue.pop(); });
  rejects([] { Array<int>().pop(); });
  queue.push(5);
  CHECK(queue.pop() == 5);
  Library lib{5,
              {{1, "Apple", "pear pear", {2, 3}},
               {2, "Orange", "apple", {3}},
               {3, "Orange", "apple", {2}},
               {4, "Lime", "apple", {}}}};
  lib.validate();
  const auto folder = std::filesystem::temp_directory_path() /
                      ("seek-core-" + std::to_string(Clock::now().time_since_epoch().count()));
  {
    Catalog e(folder, {}, true);
    e.write(lib.docs);
    auto run = [&](std::string query, bool all) {
      return search(e, Query(query, all), 0, 24).hits;
    };
    CHECK(run("APPLE, apple", false).front().index == 0);
    CHECK(run("apple pear", true).size() == 1);
    CHECK(run("apple unknown", true).empty());
    CHECK(run("apple unknown", false).size() == 4);
    rejects([&] { run("...", false); });
    CHECK(run("apple", false).back().index == 3);
    CHECK(e.trie.complete("pe") == std::vector<std::string>{"pear"});
    CHECK(e.trie.complete("zzz").empty());
    double sum = 0;
    for (double rank : e.rank) {
      sum += rank;
    }
    CHECK(std::abs(sum - 1) < 1e-9);
    CHECK((e.network().path(lib, 0, 2) == std::vector<Id>{1, 3}));
    CHECK(e.network().path(lib, 2, 0).empty());
    CHECK(e.network().path(lib, 2, 2).size() == 1);
    CHECK(run("apple AND NOT (orange OR lime)", false).size() == 1);
    CHECK(run("NOT NOT apple", false).size() == 4);
    CHECK(run("lime OR pear AND orange", false).size() == 1);
    CHECK(run("(lime OR pear) AND orange", false).empty());
    CHECK(run("apple NOT orange", false).size() == 2);
    CHECK(run("NOT (apple AND orange)", false).size() == 2);
    CHECK(run("apple AND NOT pear", false).size() == 3);
    rejects([&] { run("orange AND OR pear", false); });
    rejects([&] { run("()", false); });
    rejects([&] { run(std::string(501, 'x'), false); });
    rejects([&] { Catalog second(folder); });
  }
  std::filesystem::remove_all(folder);
  lib.erase(2);
  CHECK(lib.docs[0].links.size() == 1 && lib.docs[1].links.empty());
  lib.docs[0].saved = true;
  const auto file = "test-library.bin";
  save(lib, file);
  save(lib, file);
  auto restored = load(file);
  CHECK(restored.docs.size() == 3 && restored.docs[0].saved && restored.docs[0].links[0] == 3 &&
        restored.next == 5);
  lib.docs[0].links.push_back(1);
  rejects([&] { save(lib, file); });
  CHECK(load(file).docs[0].links.size() == 1);
  std::ofstream(file, std::ios::binary) << "SEEK01";
  rejects([&] { load(file); });
  std::filesystem::remove(file);
  auto demo = sample();
  demo.validate();
  std::cout << "All checks passed\n";
  return 0;
} catch (const std::exception &ex) {
  std::cerr << ex.what() << std::endl;
  return 1;
}
