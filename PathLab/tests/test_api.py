"""Run against a running local server: python tests/test_api.py"""
import json
import urllib.request
import urllib.error

BASE = "http://127.0.0.1:8765"
def post(data, path="/api/solve"):
    req = urllib.request.Request(BASE + path,
                                 data=json.dumps(data).encode(),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as response:
        return response.code, json.load(response)

def main():
    status, result = post({"n":5,"source":0,"edges":[[0,1,10],[0,2,3],[1,3,2],[2,1,4],[2,3,8],[2,4,2],[4,3,1]]})
    assert status == 200 and result["verified"] and result["vertices"][3] == {"id":3,"distance":6,"path":[0,2,4,3]}
    print("[PASS] Worked example C++ path 0 -> 2 -> 4 -> 3 with distance 6")
    status, result = post({"n":4,"source":0,"edges":[[0,1,3]]})
    assert status == 200 and result["vertices"][3]["distance"] is None
    print("[PASS] Unreachable vertex returns null distance")
    status, result = post({"n":1,"source":0,"edges":[]})
    assert status == 200 and result["vertices"][0]["path"] == [0]
    print("[PASS] Single-vertex graph")
    status, result = post({"n":3,"source":0,"edges":[[0,1,0],[1,2,8]]})
    assert status == 200 and result["vertices"][2]["distance"] == 8
    print("[PASS] Custom graph with zero-weight edge")
    for data in ({"n":2,"source":0,"edges":[[0,1,-1]]},
                 {"n":2,"source":0,"edges":[[0,1,5],[0,1,7]]},
                 {"n":2,"source":2,"edges":[]},
                 {"n":0,"source":0,"edges":[]}):
        status, result = post(data)
        assert status == 400 and "error" in result
    print("[PASS] Negative weight, duplicate edge, invalid source, empty visual graph rejected")
    status, result = post({"vertices": 10000, "edges": 40000, "runs": 5},
                          "/api/large-benchmark")
    assert status == 200 and result["verified"] and result["vertices"] == 10000
    assert result["edges"] == 40000 and result["reachable"] == 10000
    assert result["array"]["selection"] == 10000 * 10000
    print("[PASS] Large-graph benchmark 10,000 vertices / 40,000 edges, distances agree")
    assert "visualization" not in result
    for data in ({"vertices": 10001, "edges": 40000, "runs": 5},
                 {"vertices": 10000, "edges": 10, "runs": 5},
                 {"vertices": 100, "edges": 400, "runs": 21}):
        status, result = post(data, "/api/large-benchmark")
        assert status == 400 and "error" in result
    print("[PASS] Invalid large-benchmark sizes rejected")
    print("ALL API CHECKS PASSED.")

if __name__ == "__main__":
    main()
