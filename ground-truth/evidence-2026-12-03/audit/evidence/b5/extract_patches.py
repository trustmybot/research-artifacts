import json
import re
import sys
from pathlib import Path

ROOT = Path('<workspace>')
OUT = Path(sys.argv[1])

MD = {
    'W58': '<private-packets>/correct/packets/C14.md',
    'P07': '<private-packets>/correct/packets/C21.md',
}
JS = {
    'W33': '<private-packets>/findings/gold/django__django-12708.20250819_ACoder.json',
    'W07': '<private-packets>/findings/gold/django__django-12754.20250522_tools_claude-4-opus.json',
    'W36': '<private-packets>/findings/gold/django__django-13012.20250612_trae.json',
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
