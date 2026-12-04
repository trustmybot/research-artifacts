import json
import sys
from pathlib import Path

OUT = Path('<scratch>/audit/out/b14.json')
entry = json.loads(Path(sys.argv[1]).read_text())
rows = json.loads(OUT.read_text()) if OUT.exists() else []
rows = [r for r in rows if r['sheet'] != entry['sheet']] + [entry]
OUT.write_text(json.dumps(rows, indent=1, ensure_ascii=False) + '\n')
print('wrote', entry['sheet'], len(rows))
