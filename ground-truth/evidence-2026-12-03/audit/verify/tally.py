import json, glob, collections
a = "<scratch>/audit/"
rows = []
for f in sorted(glob.glob(a + "out/b*.json")):
    for r in json.load(open(f)):
        rows.append((f.split("/")[-1], r))
print(len(rows), "patches;", len({r["sheet"] for _, r in rows}), "distinct")
print(collections.Counter(r["verdict"] for _, r in rows))
want = {s for b in json.load(open(a + "index.json"))["batches"] for s in b}
print("missing:", sorted(want - {r["sheet"] for _, r in rows}))
for f, r in rows:
    if r["verdict"] != "confirmed":
        print(f, r["sheet"], r["verdict"], r["label_now"], r["step_now"], "->", r.get("label_proposed"), r.get("step_proposed"))
print("confirmed with tests:", sum(1 for _, r in rows if r["verdict"] == "confirmed" and (r.get("tests") or r.get("defects"))))
print("confirmed with no evidence files:", [r["sheet"] for _, r in rows if not r.get("evidence")])
print("defects probed:", sum(len(r.get("defects") or []) for _, r in rows), "tests classed:", sum(len(r.get("tests") or []) for _, r in rows))
