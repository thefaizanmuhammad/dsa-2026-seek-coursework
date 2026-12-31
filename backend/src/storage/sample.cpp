#include "models/document.hpp"

namespace seek {
Library sample() {
  return {13,
          {{1,
            "Arrays and dynamic storage",
            "An array keeps elements next to each other in memory. The address of "
            "element i is the base address plus i times the element size, which "
            "makes indexing constant time.\n\nWhen a dynamic array fills up, "
            "allocate twice the capacity and move the elements. A single resize "
            "costs O(n), but the total work over n appends stays linear. Any "
            "pointers into the old allocation must be replaced.",
            {2, 5}},
           {2,
            "Stacks and queues",
            "A stack removes the most recent item first. Push the numbers 2, 4 and "
            "6 and the first pop returns 6. A queue returns 2 for the same "
            "insertion order.\n\nThis small difference changes a graph traversal. "
            "A stack explores deeply along a branch. A queue lets breadth-first "
            "search visit every vertex at the current distance before moving "
            "farther away.",
            {1, 6, 12}},
           {3,
            "Prefix trees for autocomplete",
            "A trie shares the beginning of words. The terms graph, graphs and "
            "graphic share five edges. A marker at the end of graph lets it appear "
            "as a suggestion even though the branch continues.\n\nFollow the "
            "letters of a prefix, then use depth-first search to collect "
            "completions below that node. Stop when the suggestions list is full.",
            {2, 8}},
           {4,
            "Priority queues and heaps",
            "A binary max heap keeps each parent at least as large as either "
            "child. In a zero-based array the children of i sit at 2i + 1 and 2i + "
            "2.\n\nInsert by appending a value and moving it upward until its "
            "parent is large enough. To return the highest ranked search result, "
            "remove the root, replace it with the last item and sift down. Each "
            "operation takes O(log n) time.",
            {1, 8}},
           {5,
            "Binary search in sorted arrays",
            "Binary search maintains a range of possible answers. For the sorted "
            "values 3, 8, 12, 19 and 24, searching for 19 starts at 12. Discard "
            "the values up to and including 12, then look in the remaining "
            "half.\n\nEach step cuts the range roughly in half. The algorithm "
            "needs O(log n) comparisons. A lower bound search can also locate the "
            "first occurrence of a repeated key.",
            {1, 9}},
           {6,
            "Finding shortest paths",
            "On an unweighted graph, breadth-first search finds a path with the "
            "fewest edges. Start at the source and record the parent of each "
            "vertex as soon as it enters the queue.\n\nTo reconstruct the shortest "
            "path, walk backward from the destination using those parents and "
            "reverse the sequence. If the destination has no parent and differs "
            "from the source, there is no route. For nonnegative weighted edges, "
            "consider Dijkstra's algorithm instead.",
            {2, 4, 12}},
           {7,
            "How PageRank works",
            "PageRank models a reader following links between documents. Each page "
            "divides its current score equally among its outgoing links. A page "
            "without links distributes its share across the whole library.\n\nAt "
            "each step the reader follows a link with probability 0.85 and jumps "
            "to a random page otherwise. Repeating this process rewards citations "
            "from important documents. SEEK uses this signal to adjust scores "
            "after a text match.",
            {12, 8}},
           {8,
            "Building an inverted index",
            "An inverted index maps each word to the documents that contain it. "
            "For two notes called graph theory and graph search, the posting list "
            "for graph contains both document IDs. The list for theory has only "
            "the first.\n\nA hash table locates postings without scanning the "
            "source notes. Count repeated words within each document and give "
            "title words extra weight. A term found in few documents provides "
            "stronger evidence than a common term.",
            {10, 4, 7, 3}},
           {9,
            "Sorting algorithms",
            "Merge sort splits an array into halves until every part has one "
            "element. During a merge, compare the two front elements and take the "
            "smaller. Choosing the left element on ties preserves the original "
            "ordering of equal items.\n\nEach level of this divide and conquer "
            "algorithm visits n items. With logarithmically many levels, sorting "
            "costs O(n log n) time and the usual array implementation uses O(n) "
            "temporary space.",
            {1, 5, 4}},
           {10,
            "Hash tables",
            "A hash table converts a key into a bucket number. If two keys land in "
            "the same bucket, separate chaining stores both entries there and "
            "compares their keys during lookup.\n\nSuppose the keys 5, 13 and 21 "
            "use the remainder modulo 8. All three map to bucket 5. Growing the "
            "table and rehashing can shorten crowded chains. With a good "
            "distribution and bounded load, lookup takes constant time on average.",
            {1, 8}},
           {11,
            "Binary search trees",
            "A binary search tree keeps smaller keys to the left of a node and "
            "larger keys to the right. Inserting 8, 3, 10 and 6 places 6 to the "
            "right of 3. Inorder traversal visits 3, 6, 8 and 10.\n\nSearching "
            "follows a single branch and costs O(h), where h is the tree height. "
            "Balanced trees keep this height logarithmic. Inserting sorted keys "
            "into a plain tree can produce a chain.",
            {5, 3, 2}},
           {12,
            "Graph traversal",
            "A graph represents objects as vertices and relationships as edges. In "
            "this library every document is a vertex, and a reference from one "
            "document to another is a directed edge.\n\nBreadth-first search uses "
            "a queue to visit nearby vertices first. Depth-first search uses a "
            "stack to follow one branch before returning to explore others. Mark "
            "each vertex when you discover it to avoid revisiting cycles.\n\nWith "
            "adjacency lists, both algorithms run in O(V + E) time across the "
            "graph. Try tracing a route between two notes in the link graph.",
            {6, 7, 2}}}};
}
} // namespace seek
