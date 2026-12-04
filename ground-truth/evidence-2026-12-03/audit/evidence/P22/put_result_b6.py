"""Merge one result object (JSON file) into out/b6.json, replacing any entry with the same sheet."""
import json
import sys
from pathlib import Path

out = Path('<scratch>/audit/out/b6.json')
new = json.loads(Path(sys.argv[1]).read_text())
rows = json.loads(out.read_text()) if out.exists() else []
rows = [r for r in rows if r['sheet'] != new['sheet']] + [new]
out.write_text(json.dumps(rows, indent=1, ensure_ascii=False) + '\n')
print('wrote', new['sheet'], 'rows:', len(rows))
