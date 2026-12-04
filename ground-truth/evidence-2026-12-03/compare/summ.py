import glob
import json
import sys

S = "<scratch>/"
want = set(sys.argv[1:])
for f in sorted(glob.glob(S + "compare/group*.json")):
    for r in json.load(open(f)):
        if r["sheet"] in want:
            print("## %s %s" % (r["sheet"], r["instance"]))
            print("   " + str(r.get("summary"))[:700])
            for d in r["differences"]:
                if d.get("kind") == "work":
                    print("   WORK more=%s shown=%s G: %s | C: %s" % (d.get("more_work_by"), d.get("shown"), str(d.get("gold_outcome"))[:160], str(d.get("candidate_outcome"))[:160]))
