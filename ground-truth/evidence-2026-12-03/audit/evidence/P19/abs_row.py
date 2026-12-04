"""Write the SWE-ABS row's test_patch for one instance to a file: abs_row.py <swe-abs-rows.json> <instance_id> <out>."""
import json
import sys

rows = json.load(open(sys.argv[1]))
if isinstance(rows, dict):
    rows = rows.get("rows", list(rows.values()))
for r in rows:
    if isinstance(r, dict) and r.get("instance_id") == sys.argv[2]:
        p = r["test_patch"]
        open(sys.argv[3], "w").write(p if p.endswith("\n") else p + "\n")
        print("wrote", sys.argv[3], len(p), "chars")
