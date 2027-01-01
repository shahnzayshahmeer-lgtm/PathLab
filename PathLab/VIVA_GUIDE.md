# Viva preparation — CS332

**30-second introduction:** My CCP solves the single-source shortest path
problem in directed graphs with nonnegative weights. I implemented two
versions of Dijkstra: one scans an array to pick the smallest tentative
distance, the other uses a min-priority queue. Both relax edges in exactly
the same way. I compared accuracy, operation counts and execution time using
graphs of different sizes and densities.

1. **Why greedy?** Dijkstra selects the reachable vertex with the smallest
tentative distance. With nonnegative weights, no later path through an
unsettled vertex can improve that selected distance.
2. **What is relaxation?** If dist[u] + weight(u,v) < dist[v], replace dist[v]
and set parent[v] = u. Otherwise leave both unchanged.
3. **Why the heap?** It finds the minimum without scanning all n vertices.
Pushing a new candidate and removing the minimum cost logarithmic time
in the heap size; the heap top is constant time.
4. **Why stale entries?** C++ priority_queue does not offer decrease-key.
When a distance improves, push the new pair. If an old pair later comes
out with a distance unequal to dist[u], skip it.
5. **What are the time bounds?** Linear-scan version: Theta(V^2 + E) when
all vertices are reachable. Heap version: O(V + (E+1) log(E+2)),
conventionally O((V+E) log V) on simple graphs for V >= 2.
6. **Space?** The adjacency list stores O(V+E). Array helper data uses
O(V); lazy heap helper data is O(V+E), excluding the graph itself.
7. **Why no negative weights?** A negative edge might reduce a distance
that was finalized earlier. Bellman-Ford is an alternative for negative
edges without reachable negative cycles.
8. **Why use 64-bit integers?** A valid maximum-weight chain can have
distance 9,999,000,000, beyond signed 32-bit range.
9. **How did you validate?** Known expected examples, invalid data,
empty/single/disconnected graphs, zero weights and ties, 360 independent
Floyd-Warshall comparisons, maximum constraints, and path-weight checks.
10. **What were the performance findings?** For the measured sparse
10,000-vertex case, heap time was about 5.24 ms vs array 211.91 ms.
On the dense 100-vertex graph the array was slightly faster (21.38 vs
21.86 microseconds). Measurements vary; density and heap overhead matter.
11. **Which version should we choose?** Prefer the heap for large sparse
graphs; the simpler scan is competitive for small or dense graphs.
12. **How to run it in viva?** Compile, then run with example.txt and
inspect the paths. Run --test, then --benchmark analysis/benchmark.csv.
13. **What was the biggest limitation?** Only nonnegative weighted graphs
are supported, and the measured results depend on the graph family,
compiler and machine. An indexed decrease-key heap could reduce duplicates.

**Code map:** readGraph() validates input; relax() updates the distance;
arrayDijkstra() uses a loop to select the minimum; heapDijkstra() uses
priority_queue; pathTo() follows parents and reverses the route; floyd()
is the independent small-graph oracle; tests() validates the implementation;
timed() measures median time; benchmark() generates and compares inputs.

## Visual system demonstration
Open START_CCP.bat (or run python server.py), then open the local website.
Show source 0 and destination 3: the route is 0 → 2 → 4 → 3 with cost 6.
Change the destination to vertex 1; the shortest route is 0 → 2 → 1 with
cost 7. Add or remove edges, then calculate again. The graph is visualized
by Canvas, but all distances and timing data come from the C++ engine,
not a duplicate JavaScript algorithm. The Python server is a bridge
between frontend and C++: it validates input and forwards structured JSON.
The interface supports small interactive graphs; the console supports
the full 10,000-vertex and 200,000-edge benchmark constraints.

## Practical use case — delivery rider
Click Real World Problem Solving from the graph lab. A delivery rider needs
to minimize distance from a pickup point to a customer. The locations are
vertices and two-way roads become pairs of directed weighted edges. The
illustrative road-network data use nonnegative distances in metres. For
restaurant to Maple Apartments, the minimum route is 910 m. Closing the
Park Junction–Service Lane road removes its two directed edges, so the same
algorithm finds an alternative of 1.11 km. Closing both customer access roads
reports unreachable. The UI is a simulation, not live navigation.

## Large-graph benchmark defence (10,000 vertices / 40,000 edges)
Click **Large-graph benchmark** on the main page. The graph is generated live
in C++ (seed 2026, weights 1-1,000, reachability chain), both algorithms run
on the identical graph, generation is not timed, and the median of 5 runs is
shown with a distances-agree check.

Say it like this: "On the small demo graph the array version can be faster,
because scanning a few slots is cheaper than heap push/pop overhead. But the
array rescans all V slots for every vertex, so at V = 10,000 that is
100,000,000 slot inspections — O(V^2). The min-heap keeps the smallest
distance on top, O((V+E) log V), so on the 10,000-vertex, 40,000-edge sparse
graph it wins by a large factor. Small graph: array is fine. Big sparse
graph: min-heap is better. Exact milliseconds depend on the machine, which
is why the live numbers differ slightly from the slide; the trend and the
operation counts are the point."

If asked to change the size live, edit Vertices/Edges/Runs in the panel and
run again — e.g. 100 vertices shows a much smaller gap than 10,000.

If asked "where is the graph?", say the 10,000-vertex graph is generated
inside the C++ engine and is not drawn node by node; the panel shows the
measured times, operation counts, reachable count and distances-agree check
from that same generated graph.
