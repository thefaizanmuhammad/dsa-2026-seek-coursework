# SEEK scale test

On the local Windows machine, a GCC release build with -O1 loaded 100,000 generated field notes through 100 batches of 1,000. Each note included a unique title, zone, area, habitat, season, a common keyword, 38 generated species terms and up to two links.

| Measurement | Observed |
| --- | ---: |
| Create and index all batches through loopback HTTP | 9.86 s |
| First restart until server ready | 0.71 s |
| Median warm search engine time | 6.37 ms |
| 95th percentile warm engine time | 12.76 ms |
| Median warm HTTP round trip including JSON parsing | 10.43 ms |
| 95th percentile warm HTTP round trip | 20.83 ms |

The script warms seven queries once each, checks their counts and measures ten further repetitions per query. Queries range from a miss to a word matching the entire collection. The server returns at most 24 results per default page. Cold searches and the first graph preparation can take longer. Startup timing excludes that lazy graph work.

For **forest AND winter**, one additional indexed run took 6.96 ms and a full scan took 1,027.06 ms. Both found 10,000 matches. The scan reads the live text and tokenizes every document with the same Boolean rules. Indexed search can reuse cached postings and includes ranking. The comparison excludes network transfer and rendering. Timings vary with hardware, workload and cache state.

Run `node backend/tests/scale.mjs ./backend/build/seek.exe` from the project root to repeat the full test. The [test](../backend/tests/scale.mjs) also checks the capacity boundary, text partition boundaries, typo suggestions, graph reachability, editing, deletion, reusing the freed capacity and restarting. The browser was checked separately for the final library page and live comparison. The timings describe generated notes on this machine. Large PDFs, larger vocabularies and hosted requests may perform differently.
