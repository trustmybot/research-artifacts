import csv
import glob
import json
import sys

S = "<scratch>/"
labels = {}
for row in csv.reader(open(S + "audit/verify/labels-expected.csv")):
    if row and row[0] == "main":
        labels[(row[1], row[2])] = (row[6], row[5])
group = sys.argv[1]
want = set(sys.argv[2:])
width = 260
for f in sorted(glob.glob(S + "compare/group%s.json" % group)):
    for r in json.load(open(f)):
        if want and r["sheet"] not in want:
            continue
        lab = labels.get((r["instance"], r["agent"]), ("?", "?"))
        diffs = [d for d in r["differences"] if d.get("kind") in ("result", "work")]
        print("## %s %s [%s %s] %d result/work" % (r["sheet"], r["instance"], lab[0], lab[1], len(diffs)))
        for d in diffs:
            print("  - %s shown=%s more_work=%s | %s" % (d["kind"], d.get("shown"), d.get("more_work_by"), str(d.get("where"))[:90]))
            print("      IN: " + str(d.get("input"))[:width])
            print("      B: %s | G: %s | C: %s" % (str(d.get("base"))[:110], str(d.get("gold_outcome"))[:130], str(d.get("candidate_outcome"))[:130]))
