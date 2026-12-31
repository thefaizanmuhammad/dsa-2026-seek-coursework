# SEEK team responsibilities

This plan assigns work for review, testing and maintenance. AI assistance was used for implementation, tests, documentation and artwork. The assignments describe who is responsible for each area. They do not establish individual authorship.

## Faizan Muhammad · BSCS25040

- **Document storage** — document model, sample notes, binary catalog, originals, edits, bookmarks and deletion.
- **Server and access** — local HTTP API, JSON responses, owner authentication, public read-only access and API tests.
- **Application interface** — search and library pages, import, reader, admin, About, shared styling, motion and the performance display.

For review, follow an uploaded document from the browser to disk. Restart the server after a rejected edit and verify the saved text and links. Check that a public visitor cannot modify the library or retrieve an original.

## Hassan Malik · BSCS25133

- **Search engine** — custom containers, trie, tokenization, inverted index operations, Boolean queries, spelling correction and ranking.
- **Graph algorithms** — PageRank, breadth-first search and shortest paths.
- **Graph interface** — graph layout, interaction and animated route playback. Review the C++ algorithm tests and benchmark results.

For review, trace `graph AND (queue OR stack)` through the parser and ranked results. Work out one result's score by hand. Test a directed graph with two equally short routes and check that every edge in the returned path exists.

## Shared integration

Both partners review the interface between the catalog and the search engine, run the full build and the 100,000-document benchmark, and verify the deployment and documentation. Each partner should be able to demonstrate the complete system and explain the changes they personally made.
