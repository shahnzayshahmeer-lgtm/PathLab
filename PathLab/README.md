# Efficient shortest paths with Dijkstra's algorithm
**CS332 – Design & Analysis of Algorithms, Fall 2026**  
Instructor: Dr Saman Riaz, NIIT

## Start the interactive visual system (recommended)
1. Extract the ZIP and open the inner **CCP** folder.
2. Double-click **START_CCP.bat** on Windows. The launcher uses Python 3,
   automatically finds CodeBlocks MinGW/g++ when available, and compiles
   the C++ engine into a local .build folder.
3. Your default browser should open at **http://127.0.0.1:8765/**.
   If it does not, open that address manually. Keep the terminal running.
4. The default graph demonstrates source 0, destination 3, distance 6,
   and path 0 → 2 → 4 → 3. Add or remove vertices and edges, select another
   source/destination, and click Find shortest path. Drag vertices to arrange
   them. Each run reports the actual C++ algorithm timings and verifies both
   implementations return the same distances.
5. Press Ctrl+C in the terminal to stop the server.

Alternatively, from the CCP folder in VS Code's terminal run:
```powershell
python server.py
```
If port 8765 is busy, use `python server.py --port 8766`.
Requirements: Python 3, a C++17-compatible g++, and a recent browser.
No pip packages, Node.js or internet connection are required for the app.
The browser editor is intentionally limited to 30 vertices and 150 edges
for visual clarity.

## Large-graph benchmark (10,000 vertices / 40,000 edges)
Click **Large-graph benchmark** at the top of the main page (or scroll to the
panel). The C++ engine generates a deterministic sparse graph — default
10,000 vertices and 40,000 directed edges, seed 2026, weights 1-1,000, with a
reachability chain so every vertex is reachable — and races array-based vs
min-heap Dijkstra on exactly the same graph. Graph generation is not timed;
each reported time is the median of the selected runs (default 5), and the
panel verifies both implementations return identical distances. Vertices
(2-10,000), edges (vertices-1 to 200,000) and runs (1-20) are editable, so
the size can be changed live. This is the same sparse 10,000/40,000 case as
the presentation slide, now reproducible from the interface instead of only
from the console benchmark. Exact milliseconds vary by machine.

## Real World Problem Solving: Delivery Rider
From PathLab's main page, click **Real World Problem Solving**. The
separate delivery interface models a neighborhood as eight locations and
ten two-way roads. Choose Restaurant or Grocery as pickup; select Maple
Apartments or Business Center as the customer. The selected route is
highlighted and the system shows distance in metres/kilometres, ordered
waypoints and real C++ execution measures. Open Manage road closures to
close selected roads; both directions are removed from the algorithm.

Default restaurant → Maple Apartments: **910 m**.
Close Park Junction ↔ Service Lane: **1.11 km** alternate.
Close both roads entering Maple Apartments: **unreachable**.
Reopen roads or Reset scenario to restore availability.

This is an educational road-network simulation with illustrative distances,
not actual GPS navigation. The same C++ algorithm and API are used for both
modes. No internet or external map service is required.

## Visual system architecture
- web/index.html, style.css, app.js — graph editor, canvas rendering, route
  selection, and results. The frontend sends graph input to the Python API.
- web/delivery.html, delivery.css, delivery.js — practical delivery rider mode,
  named locations, road closures, route highlighting and comparison.
- server.py — validates graph input, invokes the compiled C++ engine using
  `--json`, and returns real shortest paths and timing measurements.
- src/main.cpp — the original Dijkstra variants, tests and benchmark, plus
  a JSON output mode for the interface.
- tests/ — API and simulated UI logic test scripts; results available in
  results/. The UI-logic test optionally uses Node.js; the app does not.
- For new visual execution evidence, capture a screenshot from your running
  browser. Browser rendering was not directly verified in the build
  environment; the API, C++ tests and simulated UI interaction tests passed.

## Contents
- src/main.cpp — C++17 implementation, input validation, baseline and optimized algorithm, validation and benchmark modes.
- datasets/ — six sample text inputs, including an invalid one.
- results/ — actual terminal outputs and environment details.
- analysis/ — measured CSV and plots plus plot-generation script.
- report/ — updated five-page CCP report in Word and PDF.
- VIVA_GUIDE.md — optional revision notes; not part of the five-page report.

## Build and run (from the CCP folder)
Install a C++17-compatible compiler (e.g., GCC/MinGW). In a terminal:
```sh
g++ -std=c++17 -O2 -Wall -Wextra -Wpedantic src/main.cpp -o dijkstra
./dijkstra < datasets/example.txt
./dijkstra --test
./dijkstra --benchmark analysis/benchmark.csv
```
On Windows in Command Prompt, compile with `-o dijkstra.exe` and run
`dijkstra.exe < datasets\example.txt`, `dijkstra.exe --test`, and
`dijkstra.exe --benchmark analysis\benchmark.csv`. In PowerShell, use
`Get-Content datasets/example.txt | .\dijkstra.exe` for the sample input.

To reproduce plots from a fresh CSV (Python with matplotlib):
```sh
python analysis/plot_results.py
```

## Input format
First line: n m source. Next m lines: u v weight (one directed edge).
Vertices are 0 through n-1. No self-loops or duplicate directed edges.
0 <= n <= 10000, 0 <= m <= min(200000, n(n-1)), 0 <= weight <= 1000000.
For an empty graph only, enter 0 0 -1. No additional tokens.
Output shows each shortest distance and one path, or INF when unreachable,
followed by instrumented selection work, edge inspections, heap events and
median time over five runs. Paths can differ if multiple paths have equal cost.

## Reproducibility
Benchmark inputs are generated deterministically in source code (seed 2026);
no external data is needed. Sparse graphs use 4n edges and a reachability
chain; chain graphs have n-1 edges; isolated graphs have no edges; dense
graphs contain all directed non-self edges. The maximum test uses n=10000,
m=200000. Random small-reference tests use seeds 1–30.
Each recorded time is the median of five measured algorithm calls, excluding
graph generation, input parsing, console display and CSV writing. Timing
includes initialization, counters, heap management and relaxation, and will
vary across machines and repetitions. No negative-weight graphs are processed.

## Deploy on Vercel
This repository also provides a Vercel-compatible static frontend plus three
Node.js serverless API adapters. They invoke the **same C++17 source**, compiled
as a statically linked Linux x86-64 executable in `engine/`. The original
Python local server and Windows launcher still work unchanged.

1. Push the project root (the folder containing `vercel.json`) to GitHub.
2. In Vercel, import that GitHub repository as a new project.
3. Use Framework Preset **Other**; the repository config sets output to `web`.
4. Deploy, then open the deployed homepage and verify example distance 6,
   delivery distance 910 m and the 10,000-vertex benchmark.

No API keys or environment variables are needed. Vercel's function duration
is capped at 60 seconds; exceptionally large benchmark requests can time out.
The original local Python server remains available for longer runs.

The public-code package excludes the personal academic report and archived
test-output files; those remain in the original private ZIP.
