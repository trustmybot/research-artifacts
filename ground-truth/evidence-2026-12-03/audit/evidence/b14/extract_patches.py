import json
import sys
from pathlib import Path

ROOT = Path('<private-packets>/findings/gold')
OUT = Path(sys.argv[1])

JS = {
    'W47': 'django__django-15467.20250519_trae.json',
    'W30': 'django__django-15554.20251215_livesweagent_claude-opus-4-5.json',
    'W21': 'django__django-15563.20250720_Lingxi-v1.5_claude-4-sonnet-20250514.json',
    'W32': 'django__django-15572.20250603_Refact_Agent_claude-4-sonnet.json',
    'W01': 'django__django-15814.20250901_warp.json',
    'W25': 'django__django-15863.20251103_sonar-foundation-agent_claude-sonnet-4-5.json',
}

for sheet, rel in JS.items():
    s = json.loads((ROOT / rel).read_text())['slots']
    d = OUT / sheet
    d.mkdir(parents=True, exist_ok=True)
    for name, key in (('gold', 'gold_patch'), ('tests', 'abs_test_patch'), ('candidate', 'candidate_patch')):
        v = s[key]
        (d / (name + '.diff')).write_text(v if v.endswith('\n') else v + '\n')
    (d / 'problem.txt').write_text(s['problem_statement'])
    (d / 'failing.txt').write_text(str(s['tests_with_counts']))
    (d / 'excerpts.txt').write_text(json.dumps(s['excerpts'], indent=1))
print('ok')
