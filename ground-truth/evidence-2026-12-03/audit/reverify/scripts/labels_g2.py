import csv
import json
import sys

audit = sys.argv[1]
rows = list(csv.DictReader(open(audit + "/verify/labels-expected.csv")))
for b in (5, 6, 7, 8):
    for x in json.load(open("%s/out/b%d.json" % (audit, b))):
        m = [r for r in rows if r["instance_id"] == x["instance"] and r["agent_id"] == x.get("agent")]
        print(x["sheet"], x["instance"], [(r["original_label"], r["label"], r["rule"]) for r in m], sorted(x.keys()))
