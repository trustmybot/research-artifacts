import json
import re
import sys
from pathlib import Path

ROOT = Path('<workspace>')
OUT = Path(sys.argv[1])

MD = {
    'P29': '<private-packets>/correct/packets/C29.md',
    'P15': '<private-packets>/correct/packets/C19.md',
    'P28': '<private-packets>/correct/packets/C27.md',
}
JS = {
    'W46': '<private-packets>/findings/gold/django__django-11239.20250731_harness_ai.json',
    'W31': '<private-packets>/findings/gold/django__django-11265.20250522_tools_claude-4-opus.json',
    'W13': '<private-packets>/findings/gold/django__django-11276.20251215_livesweagent_claude-opus-4-5.json',
}


def md_block(text, heading):
    sec = text.split('## ' + heading, 1)[1]
    m = re.search(r'```diff\n(.*?)\n```\n', sec, re.S)
    return m.group(1) + '\n'


for sheet, rel in MD.items():
    text = (ROOT / rel).read_text()
    d = OUT / sheet
    d.mkdir(parents=True, exist_ok=True)
    (d / 'gold.diff').write_text(md_block(text, 'Gold patch'))
    (d / 'tests.diff').write_text(md_block(text, 'SWE-ABS test patch'))
    (d / 'candidate.diff').write_text(md_block(text, 'Candidate patch'))

for sheet, rel in JS.items():
    s = json.loads((ROOT / rel).read_text())['slots']
    d = OUT / sheet
    d.mkdir(parents=True, exist_ok=True)
    for name, key in (('gold', 'gold_patch'), ('tests', 'abs_test_patch'), ('candidate', 'candidate_patch')):
        v = s[key]
        (d / (name + '.diff')).write_text(v if v.endswith('\n') else v + '\n')
print('ok')
