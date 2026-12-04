import glob
import json
import sys

a = "<scratch>/audit/"
want = sys.argv[1:]
rows = {}
for f in glob.glob(a + "out/b*.json"):
    for r in json.load(open(f)):
        rows[r["sheet"]] = r
for s in want:
    r = rows[s]
    print(f"## {s} {r['instance']} [{r['verdict']}] {r['label_now']} {r['step_now']} -> {r.get('label_proposed')} {r.get('step_proposed')}")
    print(r["summary"][:900])
    for d in (r.get("defects") or []):
        if d.get("result", "").startswith("candidate-only"):
            print("  * INPUT:", d["input"][:300], "| GOLD:", d["gold"][:160], "| CAND:", d["candidate"][:200])
            break
    print()
