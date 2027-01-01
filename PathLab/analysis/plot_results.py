from pathlib import Path
import csv
import math
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent
with (HERE / "benchmark.csv").open() as f:
    data = list(csv.DictReader(f))
sparse = [r for r in data if r["case"] == "sparse"]
n = [int(r["n"]) for r in sparse]
a = [float(r["array_us"]) for r in sparse]
h = [float(r["heap_us"]) for r in sparse]
# Anchor theoretical growth models at the observed first point.
array_theory = [a[0] * (v / n[0])**2 for v in n]
heap_theory = [h[0] * (v * math.log2(v)) / (n[0] * math.log2(n[0])) for v in n]
plt.rcParams.update({"font.size": 11, "axes.spines.top": False, "axes.spines.right": False})
fig, ax = plt.subplots(figsize=(8.4, 4.2))
ax.loglog(n, a, "o-", color="#183d6a", linewidth=2.2, label="Array: measured")
ax.loglog(n, h, "s-", color="#15806f", linewidth=2.2, label="Heap: measured")
ax.loglog(n, array_theory, "--", color="#183d6a", alpha=.7, label="Array model: n² (anchored)")
ax.loglog(n, heap_theory, "--", color="#15806f", alpha=.7, label="Heap model: n log₂ n (anchored)")
ax.set(xlabel="Vertices (n), with m = 4n", ylabel="Median execution time (µs)",
       title="Sparse graph: measured runtime and theoretical growth")
ax.set_xticks(n, ["100", "1,000", "10,000"])
ax.grid(True, which="major", alpha=.25)
ax.legend(loc="upper left", fontsize=9, frameon=False)
fig.tight_layout()
fig.savefig(HERE / "runtime_vs_theory.png", dpi=220)
plt.close(fig)
fig, ax = plt.subplots(figsize=(8.4,4.1))
aops = [int(r["array_scans"]) + int(r["array_edges"]) for r in sparse]
hops = [int(r["heap_comparisons"]) + int(r["heap_edges"]) for r in sparse]
ax.loglog(n, aops, "o-", linewidth=2.2, label="Array: scanned slots + edge inspections", color="#183d6a")
ax.loglog(n, hops, "s-", linewidth=2.2, label="Heap: comparisons + edge inspections", color="#15806f")
ax.set(xlabel="Vertices (n), with m = 4n", ylabel="Counted operations (proxy)",
       title="Sparse graph: instrumented selection and relaxation work")
ax.set_xticks(n, ["100", "1,000", "10,000"])
ax.grid(True, which="major", alpha=.25)
ax.legend(loc="upper left", fontsize=9, frameon=False)
fig.tight_layout()
fig.savefig(HERE / "operation_counts.png", dpi=220)
plt.close(fig)
