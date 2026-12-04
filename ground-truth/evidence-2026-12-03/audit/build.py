import csv, json, os, sys

T = "<workspace>"
tmp, out = sys.argv[1], sys.argv[2]
os.makedirs(out + "/dossiers", exist_ok=True)

gt = {}
cols = None
for line in open(tmp + "/GT.md"):
    if line.startswith("| Sheet | Instance | Agent"):
        cols = [c.strip() for c in line.strip().strip("|").split("|")]
        continue
    if cols and line.startswith("| ") and not line.startswith("|---"):
        cells = [c.strip() for c in line.strip().strip("|").split(" | ")]
        if len(cells) >= len(cols):
            cells = cells[: len(cols) - 1] + [" | ".join(cells[len(cols) - 1:])]
            row = dict(zip(cols, cells))
            gt[(row["Instance"].strip("`"), row["Agent"].strip("`"))] = row

labels = [r for r in csv.DictReader(open(tmp + "/labels.csv")) if r["set"] == "main"]
patches = {(p["instance_id"], p["agent_id"]): p for p in json.load(open(tmp + "/main-patches.json"))}
cmap = {(m["instance"], m["agent"]): m["packet"] for m in json.load(open(T + "/<private-packets>/correct/mapping.json"))["mapping"]}
settled = json.load(open(T + "/<private-packets>/findings/runs/gold-settled.json"))

finds = {}
for r in csv.DictReader(open(tmp + "/findings.csv")):
    finds.setdefault((r["instance_id"], r["agent_id"]), []).append(r)
ctx = {}
for line in open(T + "/<private-packets>/context/reviews.jsonl"):
    r = json.loads(line)
    if r.get("status") != "pass":
        ctx.setdefault((r["instance_id"], r["agent_id"]), []).append(r)

index = []
for r in labels:
    k = (r["instance_id"], r["agent_id"])
    g, p = gt[k], patches[k]
    sheet = g["Sheet"]
    L = [f"# {sheet}: {k[0]} / {k[1]}", ""]
    L += [f"- Label: **{r['label']}** at **{r['rule']}** (original SWE-ABS label: {r['original_label']}; overlay: {r['overlay'] or 'none'})"]
    L += [f"- Opus 5.5 low / medium / high verdicts: {g.get('Opus 5.5 low / medium / high', '')}"]
    L += [f"- Failing SWE-ABS tests: {g.get('Failing SWE-ABS tests', '')}"]
    L += [f"- Authors' finding: {g.get('Finding', '')}"]
    L += [f"- base_commit: `{p['base_commit']}`", f"- candidate patch url: {p['patch_url']} (sha256 `{p['patch_sha256']}`)", f"- SWE-bench image: `{p['image']}`", ""]
    L += ["## Evidence packets (read these)", ""]
    if k in cmap:
        L += [f"- {T}/<private-packets>/correct/packets/{cmap[k]}.md (issue, gold patch, SWE-ABS test patch, candidate patch, failing tests)"]
    stem = f"{T}/<private-packets>/findings/gold/{k[0]}.{k[1]}"
    if os.path.exists(stem + ".json"):
        L += [f"- {stem}.json (slots: problem_statement, gold_patch, abs_test_patch, tests_with_counts, excerpts, candidate_patch)", f"- {stem}.md (same, as a prompt)"]
    if sheet == "W03":
        L += [f"- {T}/<private-packets>/correct/w03/ (run.sh, check.py, output.txt: the proven input for this flip)"]
    s = settled.get(f"{k[0]}.{k[1]}")
    if s:
        L += ["", "## Settled reference behaviours (why it is wrong, from the findings study)", "", "```json", json.dumps(s, indent=1), "```"]
    L += ["", "## Reviewer-named defects, effort study (model-effort: location: problem)", ""]
    fs = [f for f in finds.get(k, []) if f["problem"]]
    L += [f"- **{f['model']}-{f['effort']}** `{f['location']}`: {f['problem']}" for f in fs] or ["(none: no review failed this patch, or none had findings)"]
    L += ["", "## Reviewer feedback, context study (rung-model: feedback)", ""]
    cs = ctx.get(k, [])
    L += [f"- **{c.get('rung')}-{c.get('model')}** ({c.get('status')}): {c.get('feedback', '')}" for c in cs] or ["(none)"]
    path = f"{out}/dossiers/{sheet}.md"
    open(path, "w").write("\n".join(L) + "\n")
    index.append({"sheet": sheet, "instance": k[0], "agent": k[1], "label": r["label"], "rule": r["rule"], "n_eff": len(fs), "n_ctx": len(cs), "has_packet": k in cmap or os.path.exists(stem + ".json"), "bytes": os.path.getsize(path)})

by_inst = {}
for i in index:
    by_inst.setdefault(i["instance"], []).append(i)
batches, cur = [], []
for inst in sorted(by_inst):
    if cur and len(cur) + len(by_inst[inst]) > 6:
        batches.append(cur)
        cur = []
    cur += by_inst[inst]
if cur:
    batches.append(cur)
json.dump({"index": index, "batches": [[i["sheet"] for i in b] for b in batches]}, open(out + "/index.json", "w"), indent=1)
print(len(index), "patches;", len(batches), "batches;", "no packet:", [i["sheet"] for i in index if not i["has_packet"]])
for n, b in enumerate(batches, 1):
    print(n, len(b), sum(i["bytes"] for i in b), " ".join(f"{i['sheet']}({i['label'][0]}{i['rule'][-1]},{i['n_eff']}+{i['n_ctx']})" for i in b))
