import json
import re
import sys
from pathlib import Path

ROOT = Path('<workspace>')
OUT = Path(sys.argv[1])

MD = {
    'P17': '<private-packets>/correct/packets/C13.md',
    'W26': '<private-packets>/correct/packets/C26.md',
    'P27': '<private-packets>/correct/packets/C06.md',
    'P04': '<private-packets>/correct/packets/C33.md',
}
JS = {
    'W50': '<private-packets>/findings/gold/django__django-14122.20250519_trae.json',
    'W09': '<private-packets>/findings/gold/django__django-14311.20250715_qodo_command.json',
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
