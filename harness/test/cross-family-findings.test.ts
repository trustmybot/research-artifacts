import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

import { readCsv } from "../../papers/cr-effort/claude/5.5/analysis/lib.ts";

const PAPER = join(import.meta.dirname, "..", "..", "papers", "cr-effort");
const FINDINGS = join(PAPER, "cross-family", "findings");
const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));

const key = json(join(FINDINGS, "data", "blind-key.json")) as Record<string, string | boolean>[];
const findings = json(join(FINDINGS, "outputs", "findings.json"));
const crossFamily = json(join(PAPER, "cross-family", "outputs", "cross-family.json"));
const labels = new Map(readCsv(join(PAPER, "claude", "5.5", "data", "labels.csv")).filter((r) => r.set === "main").map((r) => [`${r.instance_id}|${r.agent_id}`, r]));
const wrong = [...labels].filter(([, r]) => r.label === "wrong").map(([k]) => k);

describe("cross-family findings coding", () => {
  test("the blind key codes every setting's wrong patches once, with their current labels", () => {
    assert.equal(key.length, 561);
    assert.equal(new Set(key.map((e) => e.code)).size, key.length);
    const seen = new Set<string>();
    for (const e of key) {
      const patch = `${e.instance_id}|${e.agent_id}`;
      assert.equal(labels.get(patch)?.label, "wrong", `${e.code} is not a wrong patch`);
      assert.equal(e.label, labels.get(patch)!.label);
      assert.equal(e.rule, labels.get(patch)!.rule);
      const cell = `${e.model}|${patch}`;
      assert.ok(!seen.has(cell), `${cell} is coded twice`);
      seen.add(cell);
    }
    assert.equal(seen.size, Object.keys(crossFamily.by_model).length * wrong.length);
  });

  test("each setting's coded rejections and acceptances match cross-family.json", () => {
    assert.deepEqual([...findings.settings].sort(), Object.keys(crossFamily.by_model).sort());
    for (const s of findings.settings as string[]) {
      const b = findings.by_setting[s], rr = b.right_reason, o = b.patch_outcomes;
      const falseSuccess = crossFamily.by_model[s].false_success.k;
      assert.equal(rr.rejections, wrong.length - falseSuccess, s);
      assert.equal(b.accepted.n, falseSuccess, s);
      assert.equal(key.filter((e) => e.model === s && e.pass === "M").length, rr.rejections, s);
      assert.equal(Object.values(o as Record<string, number>).reduce((x, y) => x + y, 0), wrong.length, s);
      assert.equal(o.rejected_named, rr.named.k, s);
      assert.equal(o.rejected_partial, rr.partial, s);
      assert.equal(o.rejected_other, rr.other + rr.no_codable_finding, s);
      assert.equal(o.accepted_seen, b.accepted.feedback_named, s);
      assert.equal(o.accepted_seen + o.accepted_not_named, b.accepted.n, s);
    }
  });

  test("the adjudication log holds every adjudicated code", () => {
    const log = readCsv(join(FINDINGS, "data", "adjudication-log.csv"));
    const a = findings.adjudication;
    assert.equal(log.length, a.M.n + a.A.n);
    for (const pass of ["M", "A"]) {
      const rows = log.filter((r) => r.pass === pass);
      assert.equal(rows.length, a[pass].n);
      assert.equal(rows.filter((r) => r.basis === "a").length, a[pass].a);
      assert.equal(rows.filter((r) => r.basis === "b").length, a[pass].b);
    }
  });
});
