# SEEK implementation notes

## Search pipeline

The [tokenizer](../backend/include/search/engine.hpp) reads the title and body separately. It splits on ASCII punctuation and whitespace, keeps digits and non-ASCII bytes, and lowercases ASCII letters. Each unique term has a posting list of document positions and weighted counts. The [catalog](../backend/include/storage/catalog.hpp) appends a new revision for each edit. Decoding skips revisions that are no longer current. Bookmarks append a small metadata record without rebuilding the index or graph.

For each distinct matching query term, let **N** be the number of documents, **df** the number containing the term and **w** five times the title frequency plus the body frequency. The term contributes

```text
(1 + ln((N + 1) / (df + 1))) × (1 + ln(w))
```

The [ranking code](../backend/src/search/ranking.cpp) sums the contributions and multiplies by `1 + 0.3 × N × PageRank`. For example, with 12 documents, a rank of 0.10 multiplies the text score by 1.36. PageRank alone cannot create a match. Explicit NOT can include documents with zero text score. The [query compiler](../backend/src/search/query.cpp) converts Boolean expressions to postfix form. A per-document bitmask records which of up to 32 distinct terms are present. The default mode between words is OR. All words switches it to AND. The max heap breaks equal scores in favor of the newer document. Scores are relative to the query and library.

## Structures and complexity

| Operation | Implementation | Cost |
| --- | --- | --- |
| Append | Dynamic array doubling capacity | Amortized O(1), worst O(n) |
| Term lookup | Separate chaining with dynamic array buckets and rehashing | Expected O(1) for bounded keys, worst O(vocabulary size) |
| Suggestions | Trie with sparse byte edges, iterative depth-first traversal on an array stack | O(prefix length + visited nodes) with bounded token length and byte alphabet, up to six completions |
| Search | Read P postings, evaluate Q operations for C candidate documents, heap-order H matches and pop K | O(N + P + CQ + H log H + K log H) for ordered postings and bounded queries, excluding disk latency, spelling and graph preparation |
| Link importance | Directed adjacency lists with 40 PageRank updates | O(40 × (N + E)) for E links |
| Shortest directed path | BFS with a linked queue, parent array and reverse stack | O(N + E) time, O(N) extra space |

[Custom containers](../backend/include/structures/containers.hpp) implement growth, chaining, queue operations and heap ordering. The [trie](../backend/include/structures/trie.hpp) stores node positions so growth does not invalidate edges. The [graph](../backend/include/algorithms/graph.hpp) starts with equal ranks. Each iteration distributes 85% of a node's score across its outgoing edges and distributes the remaining 15% uniformly. Nodes with no outgoing edges spread their entire score uniformly. PageRank is approximate, with a fixed iteration budget.

The implementation uses the C++ standard library for ownership, strings, hashing, validation sets, query term sorting and boundary collections. It uses external libraries for HTTP and JSON. Check any course restrictions on these choices.

## Persistence

The current catalog uses four append-only streams. Every metadata write records an ID, title, bookmark flag, word count, text location and attachment names. A separate graph record stores outlinks. Text files hold up to 1,000 revisions per partition. Uploaded originals use a revision number and validated extension. Download names are independent of filesystem paths.

Each batch produces one compressed posting block per distinct term. Unsigned variable-length integers store gaps between revision numbers and weighted frequencies. The autocomplete stream stores term names and lengths for reconstructing disk offsets, the hash table and the trie on startup. A bounded least-recently-used cache holds up to 256 decoded lists or one million postings. Decoding filters stale entries and sorts by ID if an edit changed their order.

The server serializes requests. A library lock prevents two writers. After closing the streams it publishes the committed lengths by replacing settings.bin. Readers ignore unpublished stream tails. Text and attachment writes can leave orphan bytes after failures. There is no compaction, encryption or guarantee against power loss. Restart after a storage error. Back up the complete folder.

The graph is rebuilt lazily on the first graph-dependent read after a document change. PageRank is reused until the next document mutation. Automatic linking searches existing documents for terms from a note's title, omitting short words and common connectors. It adds up to three outgoing references when enabled. Related notes remain suggestions unless linked.

The [graph view](../frontend/src/Graph.tsx) displays up to 18 documents in the overview or six outgoing links at a time in Direct links. The C++ engine runs BFS on the entire graph. The browser receives the path IDs and loads titles for the visible section. Each section covers up to five edges and shares its last document with the next section. Replay traces the shortest path in order. Dragging a node changes only its position on screen.

## HTTP interface

The [Vercel handler](../api/index.js) accepts GET requests for documents, search, suggestions, graph nodes, paths and comparisons. The [build script](../scripts/vercel-build.sh) compiles the same C++ engine and generates the larger sample library. Both libraries run with `--public`. The owner key and local data directory stay off the deployment.

The full API below runs locally. Requests use the local server URL printed on startup. Send the owner credential as a Bearer token on mutations, original downloads and saved-list requests. Mutations also require the X-Seek header set to 1. The server checks writes before accepting the body and again at the API boundary. When the owner key is absent or public mode is enabled, no credential grants write access. Errors return a JSON object with an `error` message.

| Request | Purpose |
| --- | --- |
| GET /api/access | Whether the supplied credential grants owner access and whether the instance is read-only |
| GET /api/documents | Summaries, newest first. Add page=1 for totals. Use limit (1 to 100), offset, saved=1, filter and sort=title or rank |
| GET /api/documents/{id} | Body, references, up to 100 backlinks and related notes |
| GET /api/documents/{id}/original | Uploaded bytes, if any |
| POST /api/documents | Add title, body, numeric links and optional autoLink. Multipart uploads use a data field containing JSON with filename, plus an original file field |
| POST /api/batch | Array of 1 to 1,000 text documents. The HTTP body limit is 32 MB |
| GET /api/compare?q=graph | Run indexed search and a sequential scan, checking equal match counts |
| GET /api/nodes?ids=1,2 | Summaries for graph nodes |
| PUT /api/documents/{id} | Replace title, body and links while preserving saved state |
| PATCH /api/documents/{id} | Set the boolean saved field |
| DELETE /api/documents/{id} | Remove a document and clean up references |
| GET /api/search?q=graph&mode=any | Ranked IDs and scores. Use mode=all for implicit AND. Add page=1 to return totals, timings, explanations and snippets |
| GET /api/suggest?q=gra | Completions for the last token |
| GET /api/path?from=12&to=7 | Shortest sequence of IDs including both ends, or an empty list if unreachable |

## Testing

Run `ctest --test-dir backend/build --output-on-failure`. The [core suite](../backend/tests/core.cpp) covers container growth and ordering, search behavior, ranks, graph reachability, deletion, binary round trips and a truncated file. When Node is installed at configuration time, the [API suite](../backend/tests/api.mjs) launches a server on an assigned loopback port, exercises mutations, restarts it against a temporary library and checks the results.

For manual verification, follow the demo in the README on desktop and phone layouts. Check a query with no matches, clear it, then try a long title, an empty saved list and a document with no outgoing links.
