#!/usr/bin/env bash
set -euo pipefail

# Build the same C++ search engine for the Linux function.
mkdir -p native backend/build/deps
for header in httplib.h json.hpp; do
  read -r url hash < <(awk -v key="header($header" '$1==key {url=$2; getline; sub(/\)/,"",$1); print url,$1}' backend/CMakeLists.txt)
  file="backend/build/deps/$header"
  curl --retry 3 -fsSL "$url" -o "$file"
  echo "$hash  $file" | sha256sum -c -
done

g++ -O1 -std=c++17 -pthread -DNDEBUG -DSEEK_ROOT='"."' \
  -Ibackend/include -Ibackend/build/deps backend/src/main.cpp \
  backend/src/search/*.cpp backend/src/storage/*.cpp -o native/seek

# The benchmark generates its own corpus. Never copy the owner's data directory.
node backend/tests/scale.mjs ./native/seek --bundle
VITE_PUBLIC_DEMO=true npm --prefix frontend run build
