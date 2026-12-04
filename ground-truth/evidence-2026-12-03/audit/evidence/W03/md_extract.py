import os
import re
import sys

src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
text = open(src).read()
names = {"Gold patch": "gold_patch.txt", "SWE-ABS test patch": "abs_test_patch.txt", "Candidate patch": "candidate_patch.txt", "Issue": "problem_statement.txt"}
for heading, fname in names.items():
    m = re.search(r"^## " + re.escape(heading) + r"\n\n(`{3,})[a-z]*\n", text, re.M)
    if not m:
        print("missing", heading)
        continue
    fence = m.group(1)
    start = m.end()
    end = text.index("\n" + fence + "\n", start)
    body = text[start:end] + "\n"
    with open(os.path.join(outdir, fname), "w") as f:
        f.write(body)
    print(fname, len(body))
