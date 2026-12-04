import hashlib
import json
import re
import sys

gt_path, csv_path, changes_path, out_path = sys.argv[1:5]
sheet_key = {}
for line in open(gt_path):
    cells = line.split("|")
    if len(cells) == 11 and re.fullmatch(r" [PW]\d+ ", cells[1]):
        sheet_key[cells[1].strip()] = (cells[2].strip(" `"), cells[3].strip(" `"))
assert len(sheet_key) == 90, len(sheet_key)

changes = {}
for row in json.load(open(changes_path))["rows"]:
    assert "|" not in row["finding"], row["sheet"]
    if row["label"] or row["rule"]:
        changes[sheet_key[row["sheet"]]] = (row["sheet"], row["label"], row["rule"])

lines = open(csv_path).read().split("\n")
done = []
for i, line in enumerate(lines):
    cols = line.split(",")
    if len(cols) == 8 and cols[0] == "main" and (cols[1], cols[2]) in changes:
        sheet, label, rule = changes[(cols[1], cols[2])]
        before = (cols[5], cols[6])
        if rule:
            cols[5] = rule
        if label:
            cols[6] = label
        lines[i] = ",".join(cols)
        done.append((sheet, before, (cols[5], cols[6])))
assert len(done) == len(changes), (len(done), len(changes))
text = "\n".join(lines)
open(out_path, "w").write(text)
for d in sorted(done):
    print(d)
main = [l.split(",") for l in lines if l.startswith("main,")]
print("rows changed:", len(done), "| wrong:", sum(c[6] == "wrong" for c in main), "| correct:", sum(c[6] == "correct" for c in main))
print("sha256:", hashlib.sha256(text.encode()).hexdigest())
