import json
import os
import re
import sys

src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
if src.endswith(".json"):
    d = json.load(open(src))
    items = dict(d)
    items.update(items.pop("slots", {}))
    for k, v in items.items():
        name = os.path.join(outdir, k + (".txt" if isinstance(v, str) else ".json"))
        with open(name, "w") as f:
            if isinstance(v, str):
                f.write(v if v.endswith("\n") else v + "\n")
            else:
                json.dump(v, f, indent=1)
        print(k, type(v).__name__)
else:
    text = open(src).read()
    names = {"Gold patch": "gold_patch.txt", "SWE-ABS test patch": "abs_test_patch.txt",
             "Candidate patch": "candidate_patch.txt", "Issue": "problem_statement.txt"}
    for heading, fname in names.items():
        m = re.search(r"^## " + re.escape(heading) + r"\n\n(`{3,})[a-z]*\n", text, re.M)
        if not m:
            print("missing", heading)
            continue
        fence = m.group(1)
        end = text.index("\n" + fence + "\n", m.end())
        with open(os.path.join(outdir, fname), "w") as f:
            f.write(text[m.end():end] + "\n")
        print(fname)
