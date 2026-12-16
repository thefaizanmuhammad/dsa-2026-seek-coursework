# SEEK - Link-Aware Search Engine

SEEK is a university Data Structures and Algorithms semester project. The planned application is a link-aware document search engine built with custom data structures, search algorithms, and binary storage. This repository currently contains only the project foundation: a C++ console executable and a minimal React landing page. Search and storage features are not implemented yet.

## Team

- Faizan Muhammad (BSCS25040)
- Hassan Malik (BSCS25133)

## Technology stack

- Backend: C++17, CMake, CTest, and Ninja with GCC
- Frontend: React, TypeScript, Vite, and Tailwind CSS
- Planned HTTP and JSON libraries: cpp-httplib and nlohmann/json
- Planned persistence: custom binary files; no external database or search engine

The HTTP and JSON libraries are not installed or used in this foundation stage.

## Repository structure

```text
backend/
  include/
    structures/ algorithms/ models/ search/ storage/ server/
  src/
    structures/ algorithms/ search/ storage/ server/
    main.cpp
  tests/
  CMakeLists.txt
frontend/             React and TypeScript app
data/                 Runtime storage location
docs/                 Future project documentation
scripts/              Future development scripts
```

The empty module directories are kept in Git with `.gitkeep` files. The `data/` contents are ignored so runtime storage is not committed.

## Backend: Windows (PowerShell, MSYS2 UCRT64 GCC)

Install CMake, Ninja, and the MSYS2 UCRT64 GCC toolchain. Ensure `cmake`, `ninja`, and `g++` are on `PATH`, then run from the repository root:

```powershell
cmake -S backend -B backend/build -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Debug
cmake --build backend/build
ctest --test-dir backend/build --output-on-failure
.\backend\build\seek.exe
```

## Backend: Ubuntu

Install `g++`, `cmake`, and `ninja-build`, then run from the repository root:

```bash
cmake -S backend -B backend/build -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Debug
cmake --build backend/build
ctest --test-dir backend/build --output-on-failure
./backend/build/seek
```

## Frontend development

Use a Node.js version supported by the installed Vite version. From the repository root:

```bash
cd frontend
npm ci
npm run dev
```

To verify a production build:

```bash
npm run build
```

The frontend is currently a static landing page and does not communicate with the backend.

## Attribution and academic use

The frontend was initialized from the official Vite React TypeScript template. React, Vite, Tailwind CSS, and the other frontend dependencies retain their respective upstream licenses. Team submissions should disclose any additional assistance or external material as required by the course policy.
