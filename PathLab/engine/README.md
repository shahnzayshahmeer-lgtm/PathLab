This static Linux x86-64 binary is built from the unmodified src/main.cpp:
`g++ -std=c++17 -O2 -static -s -Wall -Wextra src/main.cpp -o engine/dijkstra-linux-x64`.
It is used by the Vercel Node function wrappers; the local Windows/Python launcher builds its own binary.
Rebuild it with a compatible Linux x86-64 compiler whenever the C++ source changes.
