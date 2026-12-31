$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    npm.cmd --prefix frontend ci
    if ($LASTEXITCODE) { throw 'Frontend dependency installation failed.' }
    npm.cmd --prefix frontend run build
    if ($LASTEXITCODE) { throw 'Frontend build failed.' }
    cmake -S backend -B backend/build -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS_RELEASE="-O1 -DNDEBUG"
    if ($LASTEXITCODE) { throw 'CMake configuration failed.' }
    cmake --build backend/build
    if ($LASTEXITCODE) { throw 'Backend build failed.' }
    ctest --test-dir backend/build --output-on-failure
    if ($LASTEXITCODE) { throw 'Tests failed.' }
    & .\scripts\owner.ps1
    if ($LASTEXITCODE) { throw 'SEEK stopped with an error.' }
} finally {
    Pop-Location
}
