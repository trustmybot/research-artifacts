import json, sys, os
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
d = json.load(open(src))
for k, v in d['slots'].items():
    ext = 'diff' if 'patch' in k else 'txt'
    with open(os.path.join(out, k + '.' + ext), 'w') as f:
        f.write(v if isinstance(v, str) else json.dumps(v, indent=1))
print(list(d['slots'].keys()), d['basis'])
