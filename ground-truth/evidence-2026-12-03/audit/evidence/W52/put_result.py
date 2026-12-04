import json
import os
import sys

OUT = "<scratch>/audit/out/b15.json"

new = json.load(open(sys.argv[1]))
rows = json.load(open(OUT)) if os.path.exists(OUT) else []
rows = [r for r in rows if r["sheet"] != new["sheet"]] + [new]
json.dump(rows, open(OUT, "w"), indent=1, ensure_ascii=False)
print("wrote", new["sheet"], "rows:", [r["sheet"] for r in rows])
