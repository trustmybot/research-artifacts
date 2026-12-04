import json
import sys
import os

src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
d = json.load(open(src))
slots = d.get("slots", {})
items = dict(d)
items.pop("slots", None)
items.update(slots)
for k, v in items.items():
    if isinstance(v, str):
        with open(os.path.join(outdir, k + ".txt"), "w") as f:
            f.write(v)
    else:
        with open(os.path.join(outdir, k + ".json"), "w") as f:
            json.dump(v, f, indent=1)
    print(k, type(v).__name__, len(v) if hasattr(v, "__len__") else v)
