import json, sys
a = "<scratch>/audit/out/"
for r in json.load(open(a + sys.argv[1])):
    if r["sheet"] in sys.argv[2:]:
        print(json.dumps(r, indent=1))
