import collections
import re
import sys

tree = None
rows = collections.defaultdict(dict)
for line in open(sys.argv[1]):
    m = re.match(r"===== (\S+)", line)
    if m:
        tree = m.group(1)
        continue
    m = re.match(r"PROBE (\S+): load_queries=(\d+) access_queries=(\d+) value=(.*)", line)
    if m:
        rows[m.group(1)][tree] = (m.group(2), m.group(3), m.group(4).strip())
    elif line.startswith(("Ran", "OK", "FAILED")):
        print(tree, line.strip())
for name, by_tree in rows.items():
    same = len(set(by_tree.values())) == 1
    print(("SAME " if same else "DIFF ") + name)
    if not same:
        for t in sys.argv[2:]:
            print("   ", t, by_tree.get(t))
