cmake_minimum_required(VERSION 3.16)

project(SEEK LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_executable(seek src/main.cpp)

enable_testing()
add_test(NAME seek_smoke COMMAND seek)
set_tests_properties(seek_smoke PROPERTIES
    PASS_REGULAR_EXPRESSION "Backend initialized successfully\\."
)
