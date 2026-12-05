import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";

import { mulberry32 as packetMulberry } from "../../papers/cr-effort/claude/5.5/findings/analysis/packet-lib.ts";
import { mulberry32, packet, recodeKey, selectCatches, type KeyEntry, type ReviewText } from "../../papers/cr-effort/claude/5.5/haiku-vs-opus/analysis/blind.ts";
import { REPO_ROOT } from "../sources.ts";

const SCRIPT = join(REPO_ROOT, "papers", "cr-effort", "claude", "5.5", "haiku-vs-opus", "analysis", "blind.ts");
const roots: string[] = [];
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

const text = (model: string, effort: string, n: number, verdict = "fail", extra: Partial<ReviewText> = {}): ReviewText => ({
  model, effort, instance_id: `django__django-${n}`, agent_id: "agent", verdict,
  feedback: `Feedback ${model} ${n}`, findings: verdict === "fail" ? [{ location: "x.py:1", problem: `Problem ${n}` }] : [], final_message: `Final ${n}`, ...extra,
});
const label = (n: number, l: string) => ({ set: "main", instance_id: `django__django-${n}`, agent_id: "agent", label: l });
const LABELS = [label(1, "wrong"), label(2, "wrong"), label(3, "correct"), label(4, "wrong"), label(5, "wrong")];
const TEXTS = [
  text("haiku", "high", 1), text("opus", "medium", 1), text("opus", "high", 1), text("haiku", "medium", 2),
  text("haiku", "high", 2, "pass"), text("opus", "medium", 2), text("haiku", "high", 3), text("opus", "medium", 3),
  text("haiku", "high", 4, "malformed", { feedback: null, findings: null }), text("opus", "medium", 5),
];
const entry = (id: number, model: string, effort: string, n: number): KeyEntry => ({ id, model, effort, instance_id: `django__django-${n}`, agent_id: "agent" });
// The prior key coded the fail verdicts on the old labels, when django__django-3 was wrong.
const PRIOR = [entry(1, "opus", "medium", 1), entry(2, "haiku", "high", 3), entry(3, "haiku", "high", 1), entry(4, "opus", "medium", 3)];

describe("haiku-vs-opus blind recode", () => {
  test("uses the generator of packet-lib.ts", () => {
    const a = mulberry32(20261107), b = packetMulberry(20261107);
    for (let i = 0; i < 5; i++) assert.equal(a(), b());
  });

  test("selects Haiku-high and Opus-medium fail or malformed verdicts on wrong patches", () => {
    const picked = selectCatches(TEXTS, LABELS).map((t) => `${t.model}-${t.effort} ${t.instance_id.slice(-1)} ${t.verdict}`);
    assert.deepEqual(picked, ["haiku-high 1 fail", "opus-medium 1 fail", "opus-medium 2 fail", "haiku-high 4 malformed", "opus-medium 5 fail"]);
  });

  test("keeps prior ids, drops those on now-correct patches and numbers the new catches from the next id in seeded order", () => {
    const { errors, key, added } = recodeKey(selectCatches(TEXTS, LABELS), PRIOR);
    assert.deepEqual(errors, []);
    assert.deepEqual(key.slice(0, 4), [PRIOR[0], { ...PRIOR[1], dropped: true }, PRIOR[2], { ...PRIOR[3], dropped: true }]);
    assert.deepEqual(added.map((a) => a.entry.id), [5, 6, 7]);
    // The seeded order is the sort of one mulberry32(20261107) draw per new catch, in texts order.
    const rand = mulberry32(20261107);
    const draws = ["opus-medium 2", "haiku-high 4", "opus-medium 5"].map((k) => [rand(), k] as const).sort((x, y) => x[0] - y[0]).map(([, k]) => k);
    assert.deepEqual(added.map((a) => `${a.entry.model}-${a.entry.effort} ${a.entry.instance_id.slice(-1)}`), draws);
    assert.deepEqual(recodeKey(selectCatches(TEXTS, LABELS), PRIOR), { errors, key, added });
  });

  test("a rerun on its own key adds nothing and clears no dropped mark", () => {
    const once = recodeKey(selectCatches(TEXTS, LABELS), PRIOR);
    const again = recodeKey(selectCatches(TEXTS, LABELS), once.key);
    assert.deepEqual(again.added, []);
    assert.deepEqual(again.key, once.key);
  });

  test("refuses a prior key that repeats an id or a review", () => {
    assert.deepEqual(recodeKey([], [PRIOR[0], { ...PRIOR[2], id: 1 }]).errors, ["prior key repeats an id"]);
    assert.match(recodeKey([], [PRIOR[0], { ...PRIOR[0], id: 9 }]).errors[0], /prior key holds review opus\|medium\|django__django-1\|agent twice/);
  });

  test("the packet holds only new ids, with the final message of a malformed review with no findings", () => {
    const { added } = recodeKey(selectCatches(TEXTS, LABELS), PRIOR);
    const md = packet(added);
    assert.deepEqual([...md.matchAll(/^### (\d+)$/gm)].map((m) => Number(m[1])), [5, 6, 7]);
    assert.ok(!/\bhaiku\b|\bopus\b|medium|high/i.test(md.replace(/Feedback (haiku|opus)/g, "")), md);
    assert.equal((md.match(/^FINAL MESSAGE:/gm) ?? []).length, 1);
    assert.match(md, /FEEDBACK: \nFINDINGS: \nFINAL MESSAGE: Final 4\n/);
    assert.match(md, /FINDINGS: \[x\.py:1\] Problem 5/);
  });

  test("the CLI writes the merged key and the packet", () => {
    const dir = mkdtempSync(join(tmpdir(), "haiku-blind-"));
    roots.push(dir);
    const p = (f: string) => join(dir, f);
    writeFileSync(p("texts.json"), JSON.stringify(TEXTS));
    writeFileSync(p("labels.csv"), "set,instance_id,agent_id,label\n" + LABELS.map((l) => `${l.set},${l.instance_id},${l.agent_id},${l.label}`).join("\n") + "\n");
    writeFileSync(p("prior.json"), JSON.stringify(PRIOR));
    const res = spawnSync(process.execPath, [SCRIPT, "--texts", p("texts.json"), "--labels", p("labels.csv"), "--prior-key", p("prior.json"), "--key-out", p("key.json"), "--packet-out", p("packet.md")], { encoding: "utf8", timeout: 60_000 });
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /5 catches: 2 kept, 3 new \(ids 5, 6, 7\), dropped 2, 4/);
    assert.equal((JSON.parse(readFileSync(p("key.json"), "utf8")) as KeyEntry[]).length, 7);
    assert.equal(spawnSync(process.execPath, [SCRIPT, "--texts", p("texts.json")], { encoding: "utf8" }).status, 2);
  });
});
