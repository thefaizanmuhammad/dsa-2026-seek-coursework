# SEEK

SEEK is a local search engine for linked documents, built for a Data Structures and Algorithms semester project by the team of Faizan Muhammad (BSCS25040) and Hassan Malik (BSCS25133).

Search the included 12 DSA notes or add your own text. Results combine keyword relevance with the link structure of the library. Open a note to follow references, inspect backlinks, edit its content or delete it. The graph shows the shortest directed path between any two notes.

[Search 12 DSA notes](https://dsa-2026-seek-coursework.vercel.app/) · [Explore 100,000 generated records](https://dsa-2026-seek-coursework.vercel.app/demo)

The Vercel demo is read-only. It runs the C++ engine on sample libraries built separately from your local files. Uploads, edits and deletions are available only through the local admin page.

## Run locally

Use Node.js 24 with npm, CMake 3.18+, Ninja and a C++17 compiler. On Windows use MSYS2 UCRT64 GCC with its bin directory on PATH. The first build needs internet for npm and two hash-checked C++ headers downloaded by CMake.

From the repository root in PowerShell, run [the startup script](scripts/start.ps1).

```powershell
.\scripts\start.ps1
```

Or run these commands from the root on Windows or Linux.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
cmake -S backend -B backend/build -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS_RELEASE="-O1 -DNDEBUG"
cmake --build backend/build
ctest --test-dir backend/build --output-on-failure
npm --prefix frontend run lint
./backend/build/seek
```

On Windows the executable is `backend\build\seek.exe`. Open [SEEK](http://127.0.0.1:8080) and leave that process running. Press Ctrl+C to stop. For frontend development start the backend, then run `npm --prefix frontend run dev` in another terminal. The Vite proxy forwards API calls to port 8080.

## Visitor and owner access

Visitors can read indexed text, titles, links and search results. They cannot upload, edit, delete, change bookmarks, view the owner's saved list or fetch originals. **Every indexed document is readable by anyone who can reach that server.** Keep private material off any shared instance.

On Windows, the startup script runs `scripts/owner.ps1`. It creates a random key outside the repository at `%LOCALAPPDATA%\SEEK\owner.key` on first use. To manage the library, open [the local admin page](http://127.0.0.1:8080/admin) directly, choose **Choose key file** and select that file. The public homepage has no admin link. The browser holds the credential only in this tab’s memory. The admin view locks on reload or after 15 minutes of inactivity. Use **Lock** before handing the computer to someone else. Locking the tab does not revoke copies of the key. Anyone with a copy of the key can act as owner. Keep it private. To rotate the generated key, stop the server, move the old key out of its location and start the script again without a custom environment key.

Running the executable directly without `SEEK_OWNER_KEY` enables read-only access. To supply a key explicitly, use a private environment variable with 32 random bytes encoded as 64 hexadecimal characters. Use the corresponding key file in the local UI. Never put it in a Vite variable, source control or URL. The UI offers owner access only on localhost and 127.0.0.1.

### Sharing a demo

For sharing, use a separate folder with only approved sample data and pass `--public`. The C++ server returns 404 for `/admin` and rejects writes even if a key is present. The server checks permissions independently of page visibility. Keep the owner server, source folder, Vite server and data directory private. SEEK binds to loopback. If hosting the public demo, put an HTTPS reverse proxy in front of that read-only instance only, rewrite the upstream Host to the local address and port, allow only GET and HEAD, and limit request rates and sizes. Public scans have a ten-second cooldown. This project has no per-user accounts or private collections within a shared instance.

## Try the demo

1. Press **/** to focus search. Try **algoritm** for spelling assistance, then **graph AND (queue OR stack)**. Operators are uppercase. NOT binds first, then AND, then OR. Any word and All words control the implicit operator between adjacent words.
2. Expand **Search performance**, replay the steps and choose **Compare with a full scan**. Open **Why this result?** to see each term's contribution and the PageRank multiplier.
3. Unlock the local owner instance and choose **Add document**. Import a text-based PDF, Word .docx, UTF-8 text or Markdown file. Check automatic linking or choose specific references. With a blank editor you can select several files at once. Each becomes a separate document.
4. Open the note to download the original, see related notes or edit the searchable text. Editing the text leaves the attachment intact. Importing a replacement while editing replaces the attachment.
5. In **Link graph**, start at **Graph traversal**. Select **Direct links** to see its three references. Choose **Priority queues and heaps** as the destination and replay the two steps through **Finding shortest paths**. Use **Clear** to return to the previous view. Drag nodes to reposition them and use **Fit graph** to reset the layout. In large collections you can find either endpoint by ID or title.

## Run a 100,000-document demonstration

From the repository root after building, run the following in PowerShell.

```powershell
node backend/tests/scale.mjs ./backend/build/seek.exe --keep
```

The script creates an isolated library, runs checks, prints timings and reports the folder it created. Run `.\backend\build\seek.exe data\seek-scale-XXXXXX 8081 --public` with that folder's actual name. Open [the demo](http://127.0.0.1:8081), search **forest AND winter** and compare against a full scan. Both should return 10,000 matches. Without `--keep`, the script also tests editing, deleting and replacing a document, then removes its temporary library.

The benchmark uses short generated field notes with structured vocabulary. It tests API indexing, persistence, queries, links, edits and deletions. It does not simulate extracting 100,000 long PDFs. See [measurements and method](docs/benchmark.md).

## Local storage

SEEK runs on the loopback interface. Use one process per library folder. For another library, pass a folder and port, for example `./backend/build/seek data/second 8090`. An optional final `--empty` starts new libraries without example notes.

```text
data/
  documents/            Original uploads and partitioned searchable text
  indexes/
    inverted.idx        Compressed posting lists
    autocomplete.idx    Term dictionary and posting block lengths
    graph.idx           Directed link records
  metadata.bin          Document IDs, titles, locations and bookmark history
  settings.bin          Version and committed stream lengths
  library.lock          Single-writer lock
  seek.bin              Original legacy library, if present
```

The first upgraded launch reads the old `data/seek.bin` once and leaves it unchanged. **Back up the whole library folder with the server stopped.** Do not share a single index file or delete the settings file. The repository ignores runtime data. Deletion removes the uploaded original and hides prior records from normal use. Old text and metadata can remain in append-only files and the legacy backup. This is not secure erasure.

Limits are 100,000 active documents, 20 MB per uploaded original, 2 MB extracted text, 240 title bytes and 1,000 outgoing links per document. The demonstration full scan is limited to 256 MB of live text. Search folds ASCII case and skips tokens longer than 64 bytes. OCR, encrypted PDFs and legacy binary .doc files are outside this importer. PDF and DOCX text extraction happens in the browser. Files are stored on the machine running SEEK.

## Implementation and team

- [Algorithms, storage format, API and test coverage](docs/technical.md)
- [Proposed team responsibilities and later commit plan](docs/team.md)

React, TypeScript, Tailwind CSS, Vite, Lucide, DM Sans and Source Serif 4 provide the interface. PDF.js extracts PDF text. fflate and the browser XML parser read DOCX document text. The C++ backend uses cpp-httplib for HTTP and nlohmann/json for the API boundary. It uses no database or external search service. Dependencies retain their upstream licenses. The initial frontend used the Vite React TypeScript template.

AI assistance was used for implementation, examples, testing, documentation and the landscape illustration.
