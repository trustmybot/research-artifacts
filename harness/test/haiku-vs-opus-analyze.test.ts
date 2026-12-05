import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";

import { toCsv } from "../../papers/cr-effort/claude/5.5/analysis/lib.ts";
import { REPO_ROOT } from "../sources.ts";

const SCRIPT = join(REPO_ROOT, "papers", "cr-effort", "claude", "5.5", "haiku-vs-opus", "analysis", "analyze.ts");
const CELLS = ["opus", "sonnet", "haiku"].flatMap((model) => ["low", "medium", "high"].map((effort) => ({ model, effort })));
const roots: string[] = [];
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

// w3 is wrong on the raw label and correct under the corrected labels; c1 is correct on both.
const PATCHES = [
  { name: "w1", raw: "wrong", corrected: "wrong" },
  { name: "w2", raw: "wrong", corrected: "wrong" },
  { name: "w3", raw: "wrong", corrected: "correct" },
  { name: "c1", raw: "correct", corrected: "correct" },
];
// The committed data files end lines with LF, which analyze.ts's parser expects.
const lfCsv = (columns: string[], rows: Record<string, unknown>[]) => toCsv(columns, rows).replaceAll("\r\n", "\n");
const ids = (name: string) => ({ instance_id: `django__django-${name}`, agent_id: "agent", patch_sha256: `sha-${name}` });
// Haiku high and Opus medium reject every patch but w2, which Opus medium passes; Haiku high's review of w2 is malformed.
const verdictOf = (model: string, effort: string, name: string) =>
  `${model}-${effort}` === "opus-medium" ? (name === "w2" ? "pass" : "fail")
    : `${model}-${effort}` === "haiku-high" ? (name === "w2" ? "malformed" : "fail")
    : (effort.length + name.length) % 2 ? "fail" : "pass";
const KEY = [
  { id: 1, model: "haiku", effort: "high", name: "w1", code: "S" },
  { id: 2, model: "opus", effort: "medium", name: "w1", code: "S" },
  { id: 3, model: "haiku", effort: "high", name: "w2", code: "R" },
  { id: 4, model: "haiku", effort: "high", name: "w3", code: "R", dropped: true },
  { id: 5, model: "opus", effort: "medium", name: "w3", code: "C", dropped: true },
];
type KeyRow = { id: number; model: string; effort: string; name: string; code: string | undefined; dropped?: boolean };

function analyze(labelOf: (p: (typeof PATCHES)[number]) => string, key: KeyRow[] = KEY) {
  const dir = mkdtempSync(join(tmpdir(), "haiku-vs-opus-"));
  roots.push(dir);
  const reviews = join(dir, "reviews.csv"), labels = join(dir, "labels.csv"), codes = join(dir, "codes.json"), keyPath = join(dir, "key.json"), out = join(dir, "results.json");
  writeFileSync(reviews, lfCsv(["model", "effort", "instance_id", "agent_id", "patch_sha256", "label", "verdict", "turns"],
    PATCHES.flatMap((p) => CELLS.map((c, i) => ({ ...c, ...ids(p.name), label: p.raw, verdict: verdictOf(c.model, c.effort, p.name), turns: i })))));
  writeFileSync(labels, lfCsv(["set", "instance_id", "agent_id", "patch_sha256", "original_label", "rule", "label"],
    PATCHES.map((p) => ({ set: "main", ...ids(p.name), original_label: p.raw, rule: "Step 1", label: labelOf(p) }))));
  writeFileSync(codes, JSON.stringify(Object.fromEntries(key.filter((k) => k.code).map((k) => [String(k.id), k.code]))));
  writeFileSync(keyPath, JSON.stringify(key.map(({ id, model, effort, name, dropped }) => ({ id, model, effort, instance_id: ids(name).instance_id, agent_id: "agent", ...(dropped ? { dropped } : {}) }))));
  const result = spawnSync(process.execPath, [SCRIPT, "--reviews", reviews, "--labels", labels, "--codes", codes, "--key", keyPath, "--out", out], { encoding: "utf8", timeout: 60_000 });
  return { result, out: () => JSON.parse(readFileSync(out, "utf8")) };
}

describe("haiku-vs-opus manual evidence coding", () => {
  test("counts the codes of the catches, a malformed one included, and skips dropped ids", () => {
    const { result, out } = analyze((p) => p.corrected);
    assert.equal(result.status, 0, result.stderr);
    const manual = out().manual_evidence_coding;
    assert.ok(!("codes_dropped_now_correct" in manual));
    assert.deepEqual([manual["haiku-high"].existing_test_failure.k, manual["haiku-high"].own_reproduction.k, manual["haiku-high"].existing_test_failure.n], [1, 1, 2]);
    assert.deepEqual([manual["opus-medium"].code_reading_only.k, manual["opus-medium"].execution_backed.n], [0, 1]);
    assert.deepEqual([manual.shared_catches, manual.same_evidence_class.k], [1, 1]);
  });

  test("refuses a coded catch on a patch the labels call correct", () => {
    const { result } = analyze((p) => p.corrected, KEY.map((k) => (k.id === 4 ? { ...k, dropped: false } : k)));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /blind code 4 is a coded catch on django__django-w3\|agent, which .* calls correct/);
  });

  test("refuses an uncoded catch: no blind id, or an id with no code", () => {
    const missing = analyze((p) => p.corrected, KEY.filter((k) => k.id !== 2));
    assert.notEqual(missing.result.status, 0);
    assert.match(missing.result.stderr, /catch opus-medium\|django__django-w1\|agent is uncoded/);
    const blank = analyze((p) => p.corrected, KEY.map((k) => (k.id === 3 ? { ...k, code: undefined } : k)));
    assert.notEqual(blank.result.status, 0);
    assert.match(blank.result.stderr, /blind code 3 has no S, R or C code/);
  });

  test("refuses a blind id on a review that passed, and one with no main label", () => {
    const passed = analyze((p) => p.corrected, [...KEY, { id: 6, model: "opus", effort: "medium", name: "w2", code: "S" }]);
    assert.notEqual(passed.result.status, 0);
    assert.match(passed.result.stderr, /blind code 6 \(opus-medium\|django__django-w2\|agent\) is not a non-pass review/);
    const unlabelled = analyze((p) => p.corrected, [...KEY, { id: 7, model: "haiku", effort: "high", name: "x9", code: "S" }]);
    assert.notEqual(unlabelled.result.status, 0);
    assert.match(unlabelled.result.stderr, /no main label .* for coded patch django__django-x9\|agent/);
  });
});
