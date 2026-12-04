import json
import os

C = "<scratch>/compare"
SHEETS = "W47 W32 W25 W01 W21 W30 W52 W60 W51 W40 W06 W19 P05 W43 W11 W17 W24".split()
out = []
for s in SHEETS:
    with open(os.path.join(C, s, "entry.json")) as f:
        out.append(json.load(f))
with open(os.path.join(C, "group6.json"), "w") as f:
    json.dump(out, f, indent=1, ensure_ascii=False)
for e in out:
    kinds = [d["kind"] for d in e["differences"]]
    print(e["sheet"], len(e["differences"]), kinds)
