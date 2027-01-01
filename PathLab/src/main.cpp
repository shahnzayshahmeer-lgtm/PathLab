#include <algorithm>
#include <chrono>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <queue>
#include <random>
#include <stdexcept>
#include <sstream>
#include <string>
#include <unordered_set>
#include <tuple>
#include <utility>
#include <vector>

using namespace std;
using ll = long long;
const ll INF = numeric_limits<ll>::max() / 4;
const int MAX_N = 10000, MAX_M = 200000, MAX_W = 1000000;

struct Edge { int to, weight; };
using Graph = vector<vector<Edge>>;
struct Stats {
    ll selection = 0, edges = 0, pushes = 0, pops = 0, stale = 0;
};
struct Result {
    vector<ll> dist;
    vector<int> parent;
    Stats stats;
    explicit Result(int n) : dist(n, INF), parent(n, -1) {}
};

// Input module: directed simple graph with nonnegative integer weights.
tuple<Graph, int, int> readGraph(istream& in) {
    int n, m, source, runs = 5;
    string firstLine;
    if (!getline(in, firstLine)) throw runtime_error("Invalid n, m or source.");
    {
        istringstream header(firstLine);
        if (!(header >> n >> m >> source)) throw runtime_error("Invalid n, m or source.");
        if (header >> runs) { string extra; if (header >> extra) throw runtime_error("Unexpected extra input."); }
        if (runs < 1 || runs > 100) throw runtime_error("Benchmark runs must be 1 to 100.");
    }
    if (false || n < 0 || n > MAX_N ||
        m < 0 || m > MAX_M || (n == 0 ? source != -1 : source < 0 || source >= n) ||
        static_cast<ll>(m) > static_cast<ll>(n) * (n - 1))
        throw runtime_error("Invalid n, m or source.");
    Graph g(n);
    unordered_set<ll> seen;
    for (int i = 0; i < m; ++i) {
        int u, v, w;
        if (!(in >> u >> v >> w) || u < 0 || u >= n || v < 0 || v >= n ||
            u == v || w < 0 || w > MAX_W)
            throw runtime_error("Invalid edge.");
        if (!seen.insert(static_cast<ll>(u) * n + v).second)
            throw runtime_error("Duplicate directed edge.");
        g[u].push_back({v, w});
    }
    string extra;
    if (in >> extra) throw runtime_error("Unexpected extra input.");
    return {g, source, runs};
}

// Shared relaxation logic keeps the two variants comparable.
bool relax(Result& r, int u, const Edge& e) {
    ++r.stats.edges;
    ll candidate = r.dist[u] + e.weight;
    if (candidate >= r.dist[e.to]) return false;
    r.dist[e.to] = candidate;
    r.parent[e.to] = u;
    return true;
}

// Baseline: linearly scan all unsettled vertices to select the smallest.
Result arrayDijkstra(const Graph& g, int s) {
    int n = static_cast<int>(g.size());
    Result r(n);
    if (n == 0) return r;
    vector<bool> used(n, false);
    r.dist[s] = 0;
    for (int i = 0; i < n; ++i) {
        int u = -1;
        for (int v = 0; v < n; ++v) {
            ++r.stats.selection; // one inspected vertex slot
            if (!used[v] && (u == -1 || r.dist[v] < r.dist[u])) u = v;
        }
        if (u == -1 || r.dist[u] == INF) break;
        used[u] = true;
        for (const Edge& e : g[u]) relax(r, u, e);
    }
    return r;
}

using Entry = pair<ll, int>; // (distance, vertex)
struct MinCompare {
    ll* comparisons;
    bool operator()(const Entry& a, const Entry& b) const {
        ++*comparisons; // one heap comparison
        return a > b;
    }
};

// Optimized variant: use a min-heap; ignore outdated entries.
Result heapDijkstra(const Graph& g, int s) {
    Result r(static_cast<int>(g.size()));
    if (g.empty()) return r;
    priority_queue<Entry, vector<Entry>, MinCompare> pq(MinCompare{&r.stats.selection});
    r.dist[s] = 0;
    pq.push({0, s}); ++r.stats.pushes;
    while (!pq.empty()) {
        auto [d, u] = pq.top(); pq.pop(); ++r.stats.pops;
        if (d != r.dist[u]) { ++r.stats.stale; continue; }
        for (const Edge& e : g[u]) {
            if (relax(r, u, e)) {
                pq.push({r.dist[e.to], e.to});
                ++r.stats.pushes;
            }
        }
    }
    return r;
}

// Output module: reconstruct one shortest path per reachable vertex.
vector<int> pathTo(const Result& r, int v) {
    if (r.dist[v] == INF) return {};
    vector<int> path;
    for (int k = 0; v != -1 && k <= static_cast<int>(r.dist.size()); ++k) {
        path.push_back(v);
        v = r.parent[v];
    }
    if (v != -1) throw runtime_error("Parent cycle.");
    reverse(path.begin(), path.end());
    return path;
}

void showResult(const Result& r) {
    if (r.dist.empty()) cout << "Empty graph: no distances.\n";
    cout << "Vertex\tDistance\tPath\n";
    for (int v = 0; v < static_cast<int>(r.dist.size()); ++v) {
        cout << v << "\t";
        if (r.dist[v] == INF) { cout << "INF\t\tUnreachable\n"; continue; }
        cout << r.dist[v] << "\t\t";
        auto path = pathTo(r, v);
        for (size_t i = 0; i < path.size(); ++i) {
            if (i) cout << " -> ";
            cout << path[i];
        }
        cout << '\n';
    }
}

void printStats(const string& name, const Stats& s, double us) {
    cout << name << ": selection work=" << s.selection
         << ", edge inspections=" << s.edges
         << ", heap pushes=" << s.pushes << ", heap pops=" << s.pops
         << ", stale pops=" << s.stale << ", time=" << fixed << setprecision(2)
         << us << " us\n";
}

// Analysis module: deterministic input generators and timing.
Graph chain(int n) {
    Graph g(n);
    for (int u = 0; u + 1 < n; ++u) g[u].push_back({u + 1, 1});
    return g;
}
Graph randomGraph(int n, int m, unsigned seed) {
    Graph g = chain(n); // guarantees every vertex is reachable from 0
    unordered_set<ll> used;
    for (int u = 0; u + 1 < n; ++u) used.insert(static_cast<ll>(u) * n + u + 1);
    mt19937 rng(seed);
    uniform_int_distribution<int> vertex(0, n - 1), weight(1, 1000);
    while (static_cast<int>(used.size()) < m) {
        int u = vertex(rng), v = vertex(rng);
        if (u != v && used.insert(static_cast<ll>(u) * n + v).second)
            g[u].push_back({v, weight(rng)});
    }
    return g;
}
Graph denseGraph(int n) {
    Graph g(n);
    for (int u = 0; u < n; ++u)
        for (int v = 0; v < n; ++v)
            if (u != v) g[u].push_back({v, 1 + (u * 31 + v * 17) % 1000});
    return g;
}
ll edgeCount(const Graph& g) {
    ll m = 0;
    for (const auto& row : g) m += row.size();
    return m;
}

// Independent reference algorithm for small graphs: Floyd-Warshall.
vector<vector<ll>> floyd(const Graph& g) {
    int n = static_cast<int>(g.size());
    vector<vector<ll>> d(n, vector<ll>(n, INF));
    for (int u = 0; u < n; ++u) {
        d[u][u] = 0;
        for (const auto& e : g[u]) d[u][e.to] = e.weight;
    }
    for (int k = 0; k < n; ++k)
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j)
                if (d[i][k] != INF && d[k][j] != INF)
                    d[i][j] = min(d[i][j], d[i][k] + d[k][j]);
    return d;
}
void require(bool b, const string& why) {
    if (!b) throw runtime_error("Test failed: " + why);
}
void checkPaths(const Graph& g, const Result& r, int s) {
    for (int v = 0; v < static_cast<int>(g.size()); ++v) {
        auto path = pathTo(r, v);
        if (r.dist[v] == INF) {
            require(path.empty(), "unreachable path");
            continue;
        }
        require(!path.empty() && path.front() == s && path.back() == v, "path endpoints");
        ll cost = 0;
        for (size_t i = 1; i < path.size(); ++i) {
            bool found = false;
            for (const auto& e : g[path[i - 1]]) {
                if (e.to == path[i]) { cost += e.weight; found = true; break; }
            }
            require(found, "path edge exists");
        }
        require(cost == r.dist[v], "path weight");
    }
}
void checkSmall(const Graph& g, int s, const vector<ll>& expected) {
    auto a = arrayDijkstra(g, s), h = heapDijkstra(g, s);
    require(a.dist == expected && h.dist == expected, "distance values");
    checkPaths(g, a, s); checkPaths(g, h, s);
}
void tests() {
    int passed = 0;
    auto pass = [&](const string& name) { cout << "[PASS] " << name << '\n'; ++passed; };
    checkSmall(Graph{}, -1, {}); pass("Empty graph");
    checkSmall(Graph(1), 0, {0}); pass("Single vertex");
    Graph disconnected(4); disconnected[0] = {{1, 3}};
    checkSmall(disconnected, 0, {0, 3, INF, INF}); pass("Disconnected components");
    Graph zero(4); zero[0] = {{1, 0}, {2, 0}}; zero[1] = {{2, 0}, {3, 4}}; zero[2] = {{3, 4}};
    checkSmall(zero, 0, {0, 0, 0, 4}); pass("Zero-weight edges and tied shortest routes");
    Graph stale(3); stale[0] = {{1, 9}, {2, 2}}; stale[2] = {{1, 1}};
    checkSmall(stale, 0, {0, 3, 2});
    require(heapDijkstra(stale, 0).stats.stale == 1, "stale entry skipped");
    pass("Outdated heap entry skipped");
    Graph known(5); known[0] = {{1, 10}, {2, 3}}; known[1] = {{3, 2}};
    known[2] = {{1, 4}, {3, 8}, {4, 2}}; known[4] = {{3, 1}};
    checkSmall(known, 0, {0, 7, 3, 6, 5}); pass("Hand-calculated example");
    vector<string> bad = {"3 1 0\n0 1 -2\n", "3 1 3\n0 1 5\n", "10001 0 0\n",
                          "3 2 0\n0 1 1\n0 1 2\n", "3 1 0\n0 3 2\n",
                          "3 1 0\n1 1 2\n", "3 1 0\n0 1\n", "3 1 0\n0 1 1000001\n"};
    for (const auto& text : bad) {
        istringstream stream(text);
        bool rejected = false;
        try { (void)readGraph(stream); } catch (const runtime_error&) { rejected = true; }
        require(rejected, "invalid graph rejected");
    }
    pass("Eight invalid inputs rejected");
    for (unsigned seed = 1; seed <= 30; ++seed) {
        Graph g = randomGraph(12, 25 + static_cast<int>(seed % 20), seed);
        auto expected = floyd(g);
        for (int s = 0; s < 12; ++s) checkSmall(g, s, expected[s]);
    }
    pass("360 source/graph combinations checked against Floyd-Warshall");
    Graph maxWeight(MAX_N);
    for (int u = 0; u + 1 < MAX_N; ++u) maxWeight[u].push_back({u + 1, MAX_W});
    auto h = heapDijkstra(maxWeight, 0), a = arrayDijkstra(maxWeight, 0);
    require(h.dist == a.dist && h.dist.back() == 9999000000LL, "64-bit distance");
    pass("Maximum vertices and weight; 64-bit distance");
    Graph maximum = randomGraph(MAX_N, MAX_M, 2026);
    require(edgeCount(maximum) == MAX_M, "maximum edge count");
    a = arrayDijkstra(maximum, 0); h = heapDijkstra(maximum, 0);
    require(a.dist == h.dist, "maximum graph agrees");
    checkPaths(maximum, h, 0);
    pass("Maximum vertices and edges; paths and distances agree");
    cout << "ALL " << passed << " TEST GROUPS PASSED.\n";
}
using Algorithm = Result (*)(const Graph&, int);
pair<Result, double> timed(Algorithm algo, const Graph& g, int source, int repeats) {
    vector<double> times;
    Result result(0);
    for (int i = 0; i < repeats; ++i) {
        auto start = chrono::steady_clock::now();
        Result current = algo(g, source);
        auto finish = chrono::steady_clock::now();
        times.push_back(chrono::duration<double, micro>(finish - start).count());
        result = move(current);
    }
    sort(times.begin(), times.end());
    return {move(result), times[times.size() / 2]};
}
void benchmark(const string& filename) {
    ofstream csv(filename);
    if (!csv) throw runtime_error("Cannot open CSV file.");
    csv << "case,n,m,array_us,heap_us,array_scans,heap_comparisons,array_edges,heap_edges,heap_pushes,heap_pops,heap_stale\n";
    cout << fixed << setprecision(2);
    csv << fixed << setprecision(3);
    auto run = [&](const string& name, const Graph& g) {
        auto [a, at] = timed(arrayDijkstra, g, 0, 5);
        auto [h, ht] = timed(heapDijkstra, g, 0, 5);
        require(a.dist == h.dist, "benchmark correctness");
        auto n = g.size(); ll m = edgeCount(g);
        cout << left << setw(12) << name << " n=" << setw(6) << n << " m=" << setw(7) << m
             << " array=" << setw(12) << at << " heap=" << setw(10) << ht << " us"
             << " speedup=" << at / max(ht, 0.001) << "x\n";
        csv << name << ',' << n << ',' << m << ',' << at << ',' << ht << ','
            << a.stats.selection << ',' << h.stats.selection << ',' << a.stats.edges << ','
            << h.stats.edges << ',' << h.stats.pushes << ',' << h.stats.pops << ',' << h.stats.stale << '\n';
    };
    for (int n : {100, 1000, 10000}) run("sparse", randomGraph(n, n * 4, 2026));
    for (int n : {100, 1000, 10000}) run("chain", chain(n));
    for (int n : {100, 1000, 10000}) run("isolated", Graph(n));
    for (int n : {50, 100, 400}) run("dense", denseGraph(n));
    run("maximum", randomGraph(MAX_N, MAX_M, 2026));
    cout << "CSV written: " << filename << " (median of five runs; all distance arrays agree).\n";
}
// JSON output for the local visual interface. The same measured C++ core is used.
void jsonStats(const Result& r, double us) {
    cout << "{\"time_us\":" << fixed << setprecision(3) << us
         << ",\"selection\":" << r.stats.selection << ",\"edges\":" << r.stats.edges
         << ",\"pushes\":" << r.stats.pushes << ",\"pops\":" << r.stats.pops
         << ",\"stale\":" << r.stats.stale << '}';
}

void solveJson() {
    auto [g, source, runs] = readGraph(cin);
    auto [a, at] = timed(arrayDijkstra, g, source, runs);
    auto [h, ht] = timed(heapDijkstra, g, source, runs);
    require(a.dist == h.dist, "both algorithms agree");
    cout << "{\"runs\":" << runs << ",\"verified\":true,\"source\":" << source << ",\"vertices\":[";
    for (int v = 0; v < static_cast<int>(g.size()); ++v) {
        if (v) cout << ',';
        cout << "{\"id\":" << v << ",\"distance\":";
        if (h.dist[v] == INF) cout << "null";
        else cout << h.dist[v];
        cout << ",\"path\":[";
        auto path = pathTo(h, v);
        for (size_t i = 0; i < path.size(); ++i) {
            if (i) cout << ',';
            cout << path[i];
        }
        cout << "]}";
    }
    cout << "],\"array\":";
    jsonStats(a, at);
    cout << ",\"heap\":";
    jsonStats(h, ht);
    cout << "}\n";
}

// Large-graph benchmark for the visual interface: generate the graph in C++
// (deterministic seed), then time both variants on exactly the same graph.
// Generation is excluded from the measured algorithm time.
void largeBenchmarkJson() {
    int n, m, runs = 5;
    unsigned seed = 2026;
    if (!(cin >> n >> m >> runs >> seed)) throw runtime_error("Invalid large benchmark input.");
    string extra;
    if (cin >> extra) throw runtime_error("Unexpected extra input.");
    if (n < 2 || n > MAX_N) throw runtime_error("Vertices must be 2 to 10000.");
    if (m < n - 1 || m > MAX_M || static_cast<ll>(m) > static_cast<ll>(n) * (n - 1))
        throw runtime_error("Edges must be at least vertices-1 and at most 200000.");
    if (runs < 1 || runs > 20) throw runtime_error("Benchmark runs must be 1 to 20.");
    Graph g = randomGraph(n, m, seed); // chain inside guarantees reachability
    require(edgeCount(g) == m, "generated edge count");
    auto [a, at] = timed(arrayDijkstra, g, 0, runs);
    auto [h, ht] = timed(heapDijkstra, g, 0, runs);
    require(a.dist == h.dist, "both algorithms agree");
    ll reachable = 0;
    for (ll d : h.dist) if (d != INF) ++reachable;
    auto destPath = pathTo(h, n - 1);
    double speedup = (at > 0 && ht > 0) ? max(at, ht) / min(at, ht) : 0;
    cout << "{\"vertices\":" << n << ",\"edges\":" << m << ",\"runs\":" << runs
         << ",\"seed\":" << seed << ",\"verified\":true,\"reachable\":" << reachable
         << ",\"destination\":" << n - 1 << ",\"destination_distance\":" << h.dist[n - 1]
         << ",\"destination_path_vertices\":" << destPath.size()
         << ",\"speedup\":" << fixed << setprecision(3) << speedup
         << ",\"winner\":\"" << (ht < at ? "heap" : (at < ht ? "array" : "tie")) << "\""
         << ",\"array\":";
    jsonStats(a, at);
    cout << ",\"heap\":";
    jsonStats(h, ht);
    cout << "}\n";
}

int main(int argc, char** argv) {
    try {
        if (argc == 2 && string(argv[1]) == "--json") { solveJson(); return 0; }
        if (argc == 2 && string(argv[1]) == "--large-benchmark-json") { largeBenchmarkJson(); return 0; }
        if (argc == 2 && string(argv[1]) == "--test") { tests(); return 0; }
        if (argc == 3 && string(argv[1]) == "--benchmark") { benchmark(argv[2]); return 0; }
        if (argc != 1) throw runtime_error("Usage: dijkstra [--test | --benchmark FILE | --json | --large-benchmark-json]");
        auto [g, source, runs] = readGraph(cin);
        auto [a, at] = timed(arrayDijkstra, g, source, runs);
        auto [h, ht] = timed(heapDijkstra, g, source, runs);
        require(a.dist == h.dist, "both algorithms agree");
        cout << "Dijkstra shortest paths | vertices=" << g.size() << " edges=" << edgeCount(g)
             << " source=" << source << '\n';
        showResult(h);
        cout << "\nPerformance (median of " << runs << " runs)\n";
        printStats("Array", a.stats, at);
        printStats("Heap ", h.stats, ht);
        cout << "Verification: both algorithms agree.\n";
    } catch (const exception& e) {
        cerr << "Error: " << e.what() << '\n';
        return 1;
    }
}
