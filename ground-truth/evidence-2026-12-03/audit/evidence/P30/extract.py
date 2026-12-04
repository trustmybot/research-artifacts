import json
import re
import sys
from pathlib import Path

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)

GOLD = Path('<private-packets>/findings/gold')
PK = Path('<private-packets>/correct/packets')

jsons = {
    'W57': 'django__django-11848.20250515_Refact_Agent.json',
    'W14': 'django__django-11885.20250928_trae_doubao_seed_code.json',
    'W15': 'django__django-11999.20250929_Prometheus_v1.2_gpt5.json',
}
for sheet, f in jsons.items():
    d = json.loads((GOLD / f).read_text())
    s = d['slots']
    print(sheet, d['basis'], {k: (type(v).__name__, len(str(v))) for k, v in s.items()})
    for k in ('gold_patch', 'abs_test_patch', 'candidate_patch'):
        v = s[k]
        if not isinstance(v, str):
            v = json.dumps(v)
        (out / f'{sheet}.{k}.diff').write_text(v if v.endswith('\n') else v + '\n')
    (out / f'{sheet}.slots.json').write_text(json.dumps(s, indent=1))

mds = {'P30': 'C31.md', 'W18': 'C34.md', 'P06': 'C22.md'}
names = {'Gold patch': 'gold_patch', 'SWE-ABS test patch': 'abs_test_patch', 'Candidate patch': 'candidate_patch'}
for sheet, f in mds.items():
    text = (PK / f).read_text()
    for title, key in names.items():
        m = re.search(r'^## ' + re.escape(title) + r'\n\n```diff\n(.*?)^```\n', text, re.S | re.M)
        (out / f'{sheet}.{key}.diff').write_text(m.group(1))
        print(sheet, key, len(m.group(1)))
