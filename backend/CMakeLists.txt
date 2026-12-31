cmake_minimum_required(VERSION 3.18)
project(SEEK LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

function(header name url hash)
  file(DOWNLOAD "${url}" "${CMAKE_BINARY_DIR}/deps/${name}"
       EXPECTED_HASH SHA256=${hash} TLS_VERIFY ON)
endfunction()
header(httplib.h https://raw.githubusercontent.com/yhirose/cpp-httplib/v0.20.1/httplib.h
  7d3f813d05dad23b9c66eb6d9c1ff3d66f6acfaf6e5900ce960f7990e78079ea)
header(json.hpp https://raw.githubusercontent.com/nlohmann/json/v3.12.0/single_include/nlohmann/json.hpp
  aaf127c04cb31c406e5b04a63f1ae89369fccde6d8fa7cdda1ed4f32dfc5de63)

add_library(core
  src/search/query.cpp
  src/search/ranking.cpp
  src/storage/library.cpp
  src/storage/sample.cpp
)
target_include_directories(core PUBLIC include)
add_executable(seek src/main.cpp)
find_package(Threads REQUIRED)
target_link_libraries(seek PRIVATE core Threads::Threads)
target_include_directories(seek SYSTEM PRIVATE "${CMAKE_BINARY_DIR}/deps")
target_compile_definitions(seek PRIVATE SEEK_ROOT="${CMAKE_CURRENT_SOURCE_DIR}/..")
if(WIN32)
  target_link_libraries(seek PRIVATE ws2_32 crypt32)
  target_compile_definitions(seek PRIVATE _WIN32_WINNT=0x0A00)
  if(MINGW)
    target_compile_options(seek PRIVATE -Wa,-mbig-obj)
  endif()
endif()
enable_testing()
add_executable(seek_tests tests/core.cpp)
target_link_libraries(seek_tests PRIVATE core)
add_test(NAME seek_core COMMAND seek_tests)
find_program(NODE node)
if(NODE)
  add_test(NAME seek_api COMMAND "${NODE}" "${CMAKE_CURRENT_SOURCE_DIR}/tests/api.mjs" $<TARGET_FILE:seek>)
  set_tests_properties(seek_api PROPERTIES TIMEOUT 45)
endif()
