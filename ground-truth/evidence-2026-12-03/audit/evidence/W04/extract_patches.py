"""Extract gold / SWE-ABS test / candidate patches from the evidence packets into $TMPDIR/audit/b13/patches/.
usage: python extract_patches.py <outdir>"""
import json
import re
import sys
from pathlib import Path

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
GOLD = Path("<private-packets>/findings/gold")
PK = Path("<private-packets>/correct/packets")

json_packets = {
    "W04": "django__django-15278.20250929_Prometheus_v1.2_gpt5.json",
    "P24": "django__django-15280.20251021_SalesforceAIResearch_SAGE_bash_only.json",
    "W41": "django__django-15280.20250929_Prometheus_v1.2_gpt5.json",
    "W10": "django__django-15315.20250715_qodo_command.json",
}
md_packets = {"P11": "C07.md", "P16": "C08.md"}


def norm(s):
    return s if s.endswith("\n") else s + "\n"


for sheet, fn in json_packets.items():
    d = json.loads((GOLD / fn).read_text())["slots"]
    for slot, name in [("gold_patch", "gold"), ("abs_test_patch", "abs"), ("candidate_patch", "cand")]:
        v = d[slot]
        if isinstance(v, dict):
            v = v.get("text") or v.get("patch") or json.dumps(v)
        (OUT / f"{sheet}.{name}.diff").write_text(norm(v))
    (OUT / f"{sheet}.issue.txt").write_text(str(d["problem_statement"]))
    (OUT / f"{sheet}.tests.txt").write_text(json.dumps(d.get("tests_with_counts"), indent=1))

for sheet, fn in md_packets.items():
    text = (PK / fn).read_text()
    secs = re.split(r"^## ", text, flags=re.M)
    for sec in secs:
        title = sec.split("\n", 1)[0].strip()
        m = re.search(r"^```(?:diff|text)\n(.*?)^```", sec, flags=re.M | re.S)
        name = {"Gold patch": "gold", "SWE-ABS test patch": "abs", "Candidate patch": "cand", "Issue": "issue"}.get(title)
        if name and m:
            (OUT / f"{sheet}.{name}.{'txt' if name == 'issue' else 'diff'}").write_text(norm(m.group(1)))

for p in sorted(OUT.iterdir()):
    print(p.name, p.stat().st_size)
