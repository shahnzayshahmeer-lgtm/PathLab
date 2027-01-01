"""Run the visual shortest path system locally; no third-party Python packages needed."""
from pathlib import Path
import argparse
import json
import os
import shutil
import subprocess
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
SOURCE = ROOT / "src" / "main.cpp"
BUILD = ROOT / ".build"
BINARY = BUILD / ("dijkstra.exe" if os.name == "nt" else "dijkstra")
ENV = os.environ.copy()


def compiler():
    """Use a compiler from PATH or the CodeBlocks installation on Windows."""
    paths = [shutil.which("g++")]
    if os.name == "nt":
        for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)")):
            if base:
                paths.extend(str(Path(base) / folder / "bin" / "g++.exe")
                             for folder in ("CodeBlocks/MinGW", "Dev-Cpp/MinGW64",
                                            "Embarcadero/Dev-Cpp/TDM-GCC-64"))
    for path in paths:
        if path and Path(path).is_file():
            ENV["PATH"] = str(Path(path).parent) + os.pathsep + ENV.get("PATH", "")
            return str(path)
    return None


def build():
    cc = compiler()
    if not cc:
        raise RuntimeError("C++ compiler not found. Add CodeBlocks MinGW/bin to PATH or install GCC.")
    BUILD.mkdir(exist_ok=True)
    if not BINARY.is_file() or SOURCE.stat().st_mtime > BINARY.stat().st_mtime:
        print("Compiling C++ engine...", flush=True)
        result = subprocess.run([cc, "-std=c++17", "-O2", "-Wall", "-Wextra",
                                 str(SOURCE), "-o", str(BINARY)], env=ENV,
                                capture_output=True, text=True, timeout=90)
        if result.returncode:
            raise RuntimeError("Compilation failed:\n" + result.stderr)
    print("C++ engine is ready.", flush=True)


def as_input(data):
    if not isinstance(data, dict):
        raise ValueError("Request must be an object.")
    n, source, edges = data.get("n"), data.get("source"), data.get("edges")
    if type(n) is not int or not 1 <= n <= 30:
        raise ValueError("Visual graph must contain 1 to 30 vertices.")
    if type(source) is not int or not 0 <= source < n:
        raise ValueError("Select a valid source vertex.")
    if not isinstance(edges, list) or len(edges) > 150:
        raise ValueError("Visual graph supports at most 150 directed edges.")
    runs = data.get("runs", 5)
    if type(runs) is not int or not 1 <= runs <= 100:
        raise ValueError("Benchmark runs must be 1 to 100.")
    lines = [f"{n} {len(edges)} {source} {runs}"]
    seen = set()
    for edge in edges:
        if (not isinstance(edge, list) or len(edge) != 3 or
                any(type(x) is not int for x in edge)):
            raise ValueError("Each edge must contain three integers.")
        u, v, w = edge
        if not (0 <= u < n and 0 <= v < n and u != v and 0 <= w <= 1000000):
            raise ValueError("Invalid edge: use different vertices and weight 0–1,000,000.")
        if (u, v) in seen:
            raise ValueError("Duplicate directed edge.")
        seen.add((u, v))
        lines.append(f"{u} {v} {w}")
    return "\n".join(lines) + "\n"


def solve(data):
    graph_input = as_input(data)
    proc = subprocess.run([str(BINARY), "--json"], input=graph_input,
                          capture_output=True, text=True, env=ENV, timeout=15)
    if proc.returncode:
        raise RuntimeError(proc.stderr.strip() or f"C++ engine exited ({proc.returncode}).")
    return json.loads(proc.stdout)


def large_benchmark(data):
    """Generate a large graph inside the C++ engine and benchmark both variants."""
    if not isinstance(data, dict):
        raise ValueError("Request must be an object.")
    n = data.get("vertices", 10000)
    m = data.get("edges", 40000)
    runs = data.get("runs", 5)
    if type(n) is not int or not 2 <= n <= 10000:
        raise ValueError("Vertices must be 2 to 10,000.")
    if type(m) is not int or not n - 1 <= m <= min(200000, n * (n - 1)):
        raise ValueError("Edges must be at least vertices-1 and at most 200,000.")
    if type(runs) is not int or not 1 <= runs <= 20:
        raise ValueError("Benchmark runs must be 1 to 20.")
    proc = subprocess.run([str(BINARY), "--large-benchmark-json"],
                          input=f"{n} {m} {runs} 2026\n",
                          capture_output=True, text=True, env=ENV, timeout=120)
    if proc.returncode:
        raise RuntimeError(proc.stderr.strip() or f"C++ engine exited ({proc.returncode}).")
    return json.loads(proc.stdout)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB), **kwargs)

    def send_json(self, status, payload):
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/api/health":
            self.send_json(200, {"status": "ready", "engine": "C++17"})
        else:
            super().do_GET()

    def do_POST(self):
        if self.path not in ("/api/solve", "/api/large-benchmark"):
            self.send_json(404, {"error": "Unknown endpoint."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 1 <= length <= 32768:
                raise ValueError("Invalid request length.")
            data = json.loads(self.rfile.read(length))
            self.send_json(200, large_benchmark(data) if self.path == "/api/large-benchmark" else solve(data))
        except (UnicodeError, ValueError) as e:
            self.send_json(400, {"error": str(e)})
        except (RuntimeError, subprocess.SubprocessError) as e:
            self.send_json(500, {"error": str(e)})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    try:
        build()
        server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
        url = f"http://127.0.0.1:{args.port}"
        print(f"Visual CCP is running at {url}\nKeep this terminal open. Press Ctrl+C to stop.", flush=True)
        if not args.no_browser:
            threading.Timer(0.5, lambda: webbrowser.open(url)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")
        finally:
            server.server_close()
    except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
