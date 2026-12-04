"""Usage: split_diff.py <probe log> <tree A> <tree B>
Splits a run_probe.sh log by '=== tree' header and prints the cases whose output differs between the two trees."""
import re
import sys

text = open(sys.argv[1]).read()
parts = dict(re.findall(r'^=== tree (\S+)\n(.*?)(?=^=== tree |\Z)', text, re.S | re.M))


def cases(body):
    return dict(re.findall(r'^## (.*?)\n(.*?)(?=^## |\Z)', body, re.S | re.M))


a, b = cases(parts[sys.argv[2]]), cases(parts[sys.argv[3]])
diff = [k for k in a if a.get(k) != b.get(k)]
print('%s vs %s: %d cases, %d differ' % (sys.argv[2], sys.argv[3], len(a), len(diff)))
for k in diff:
    print('##', k)
    print('  ' + sys.argv[2] + ':', a[k].strip().replace('\n', '\n    '))
    print('  ' + sys.argv[3] + ':', b.get(k, '').strip().replace('\n', '\n    '))
