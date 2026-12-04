import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import {
  agreement,
  codeOutcome,
  groupBy,
  joinResults,
  loadLabels,
  lookup,
  metrics,
  pairedTable,
  pairedTests,
  parseCsv,
  readCsv,
  readExclusions,
  reducers,
  scoreJoined,
  withoutExcluded,
  withoutLimitReruns,
  type MalformedAs,
  type Row,
  type Scored,
} from "../analysis/index.ts";
import { cohenKappa, mcnemarTwoSided, newcombePaired, tangoCi, tangoNonInferiorityP, wilson, youdenCi } from "../analysis/stats.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "analysis-metrics-"));

describe("parseCsv", () => {
  test("reads quoted commas, quotes, line breaks and CRLF records", () => {
    const text = '﻿a,b,c\r\n1,"x, y","say ""hi"""\r\n2,"two\r\nlines",\r\n';
    assert.deepEqual(parseCsv(text), [
      { a: "1", b: "x, y", c: 'say "hi"' },
      { a: "2", b: "two\r\nlines", c: "" },
    ]);
  });

  test("reads LF records with no trailing newline", () => {
    assert.deepEqual(parseCsv("a,b\n1,2\n3,"), [{ a: "1", b: "2" }, { a: "3", b: "" }]);
  });

  test("keeps a quoted empty last field", () => {
    assert.deepEqual(parseCsv('a,b\n1,""'), [{ a: "1", b: "" }]);
  });

  test("an empty file has no rows, a header alone has none either", () => {
    assert.deepEqual(parseCsv(""), []);
    assert.deepEqual(parseCsv("a,b\r\n"), []);
  });

  test("a record with the wrong field count throws with its number", () => {
    assert.throws(() => parseCsv("a,b\n1,2\n3\n", "x.csv"), /x\.csv: record 3 has 1 fields, the header has 2/);
  });

  test("an unterminated quote throws", () => {
    assert.throws(() => parseCsv('a\n"open\n', "x.csv"), /x\.csv: unterminated quoted field/);
  });

  test("readCsv returns the rows and the sha256 of the file's bytes", () => {
    const path = join(tmp(), "r.csv");
    const text = "a,b\n1,2\n";
    writeFileSync(path, text);
    assert.deepEqual(readCsv(path), { rows: [{ a: "1", b: "2" }], sha256: createHash("sha256").update(text).digest("hex") });
  });
});

const LABELS: Row[] = parseCsv([
  "set,instance_id,agent_id,patch_sha256,original_label,rule,label,overlay",
  "main,i1,ag1,s1,wrong,Step 1,wrong,",
  "main,i2,ag1,s2,correct,Step 7,correct,",
  "main,i3,ag2,s3,wrong,Step 1,wrong,",
  "pilot,i4,ag1,s4,wrong,Step 1,wrong,",
].join("\n"));

describe("labels, exclusions and the join", () => {
  test("loadLabels keys the main set by the chosen column", () => {
    assert.deepEqual([...loadLabels(LABELS, { key: "patch_sha256" }).keys()], ["s1", "s2", "s3"]);
    assert.deepEqual([...loadLabels(LABELS, { key: "instance_id", sets: ["main", "pilot"] }).keys()], ["i1", "i2", "i3", "i4"]);
    assert.equal(loadLabels(LABELS, { key: "patch_sha256" }).get("s2")!.label, "correct");
  });

  test("loadLabels refuses duplicates, unscorable labels and unknown keys", () => {
    const dup = [...LABELS, { ...LABELS[0], patch_sha256: "s9" }];
    assert.throws(() => loadLabels(dup, { key: "instance_id" }), /duplicate main label for instance_id i1/);
    assert.throws(() => loadLabels([{ ...LABELS[0], label: "unsure" }], { key: "patch_sha256" }), /label "unsure", expected wrong or correct/);
    assert.throws(() => loadLabels(LABELS, { key: "agent_id" as "instance_id" }), /unknown join key "agent_id"; valid: patch_sha256, instance_id/);
  });

  test("joinResults pairs results to labels and reports missing labels and orphan results", () => {
    const labels = loadLabels(LABELS, { key: "patch_sha256" });
    const results = [{ patch_sha256: "s1", verdict: "fail" }, { patch_sha256: "s3", verdict: "pass" }, { patch_sha256: "s7", verdict: "pass" }];
    const { joined, missing, orphans } = joinResults(results, labels, { key: "patch_sha256" });
    assert.deepEqual(joined.map((j) => [j.key, j.label.label, j.result.verdict]), [["s1", "wrong", "fail"], ["s3", "wrong", "pass"]]);
    assert.deepEqual(missing.map((m) => m.key), ["s2"]);
    assert.deepEqual(orphans, [{ patch_sha256: "s7", verdict: "pass" }]);
  });

  test("joinResults by instance_id, and a duplicate result throws", () => {
    const labels = loadLabels(LABELS, { key: "instance_id" });
    const { joined } = joinResults([{ instance_id: "i2", verdict: "pass" }], labels, { key: "instance_id" });
    assert.deepEqual(joined.map((j) => j.label.patch_sha256), ["s2"]);
    assert.throws(() => joinResults([{ instance_id: "i2" }, { instance_id: "i2" }], labels, { key: "instance_id" }), /duplicate result for instance_id i2/);
    assert.throws(() => joinResults([{ instance_id: "" }], labels, { key: "instance_id" }), /a row has no instance_id/);
  });

  test("withoutLimitReruns drops rows whose limit_rerun_of is non-blank", () => {
    const rows: Row[] = [{ id: "a", limit_rerun_of: "" }, { id: "b", limit_rerun_of: "run-1" }, { id: "c", limit_rerun_of: "  " }, { id: "d" }];
    assert.deepEqual(withoutLimitReruns(rows).map((r) => r.id), ["a", "c", "d"]);
  });

  test("readExclusions and withoutExcluded drop excluded patches", () => {
    const path = join(tmp(), "ex.json");
    writeFileSync(path, JSON.stringify([{ instance_id: "i3", agent_id: "ag2", reason: "label_mismatch" }]));
    const { keys } = readExclusions(path);
    assert.deepEqual(withoutExcluded(LABELS, keys).map((r) => r.instance_id), ["i1", "i2", "i4"]);
    writeFileSync(path, JSON.stringify({ instance_id: "i3" }));
    assert.throws(() => readExclusions(path), /expected a JSON array/);
  });
});

describe("outcome coding", () => {
  test("pass accepts, fail rejects, anything else follows malformed_as", () => {
    for (const malformedAs of ["reject", "accept"] as const) {
      assert.equal(codeOutcome("pass", malformedAs), "accept");
      assert.equal(codeOutcome("fail", malformedAs), "reject");
      for (const odd of ["", "PASS", "error", undefined]) assert.equal(codeOutcome(odd, malformedAs), malformedAs);
    }
    assert.throws(() => codeOutcome("pass", "skip" as MalformedAs), /unknown malformed_as "skip"; valid: reject, accept/);
  });

  test("scoreJoined codes each joined review under both malformed_as values", () => {
    const labels = loadLabels(LABELS, { key: "patch_sha256" });
    const results = [
      { patch_sha256: "s1", verdict: "", cost_usd: "0.5" },
      { patch_sha256: "s2", verdict: "fail", cost_usd: "" },
      { patch_sha256: "s3", verdict: "pass", cost_usd: "0.25" },
    ];
    const { joined } = joinResults(results, labels, { key: "patch_sha256" });
    assert.deepEqual(scoreJoined(joined, "reject").map((s) => [s.key, s.reject, s.cost_usd]), [["s1", true, 0.5], ["s2", true, null], ["s3", false, 0.25]]);
    assert.deepEqual(scoreJoined(joined, "accept").map((s) => s.reject), [false, true, false]);
    assert.throws(() => scoreJoined(joinResults([{ patch_sha256: "s1", verdict: "pass", cost_usd: "x" }], labels, { key: "patch_sha256" }).joined, "reject"), /non-numeric cost_usd "x"/);
  });
});

// 5 wrong patches (3 caught), 4 correct patches (1 false alarm).
const UNITS: Scored[] = [
  { key: "w1", label: "wrong", reject: true, cost_usd: 0.1 },
  { key: "w2", label: "wrong", reject: true, cost_usd: 0.2 },
  { key: "w3", label: "wrong", reject: true, cost_usd: null },
  { key: "w4", label: "wrong", reject: false, cost_usd: 0.3 },
  { key: "w5", label: "wrong", reject: false, cost_usd: 0.1 },
  { key: "c1", label: "correct", reject: true, cost_usd: 0.1 },
  { key: "c2", label: "correct", reject: false, cost_usd: 0.1 },
  { key: "c3", label: "correct", reject: false, cost_usd: 0.1 },
  { key: "c4", label: "correct", reject: false, cost_usd: 0.2 },
];

describe("metrics registry", () => {
  test("rates carry Wilson CIs", () => {
    assert.deepEqual(metrics.catch_rate(UNITS), { k: 3, n: 5, rate: 0.6, wilson_95: wilson(3, 5) });
    assert.deepEqual(metrics.miss_rate(UNITS), { k: 2, n: 5, rate: 0.4, wilson_95: wilson(2, 5) });
    assert.deepEqual(metrics.false_alarm_rate(UNITS), { k: 1, n: 4, rate: 0.25, wilson_95: wilson(1, 4) });
  });

  test("Youden J and balanced accuracy", () => {
    assert.deepEqual(metrics.youden_j(UNITS), youdenCi(3, 5, 1, 4));
    assert.ok(Math.abs(metrics.youden_j(UNITS).estimate - 0.35) < 1e-12);
    assert.ok(Math.abs(metrics.balanced_accuracy(UNITS) - 0.675) < 1e-12);
  });

  test("cost summary skips unpriced reviews and cost per catch divides the total by catches", () => {
    const cost = metrics.cost_summary(UNITS);
    assert.equal(cost.reviews, 9);
    assert.equal(cost.priced, 8);
    assert.equal(cost.missing, 1);
    assert.ok(Math.abs(cost.total_usd - 1.2) < 1e-12);
    assert.ok(Math.abs(cost.mean_usd! - 0.15) < 1e-12);
    assert.ok(Math.abs(metrics.cost_per_catch(UNITS)! - 0.4) < 1e-12);
    assert.equal(metrics.cost_per_catch(UNITS.filter((u) => !u.reject)), null);
  });
});

describe("reducers over repeats", () => {
  test("majority vote over odd repeats, a tie throws", () => {
    assert.deepEqual(reducers.majority_vote([[true, true, false], [false, true, false], [true, true, true]]), [true, false, true]);
    assert.throws(() => reducers.majority_vote([[true, false]]), /unit 0 has a tie \(1 of 2\)/);
  });

  test("flip rate counts units whose repeats disagree, with a Wilson CI", () => {
    const flips = reducers.flip_rate([[true, false], [true, true], [false, false, true], [false, false], [true]]);
    assert.deepEqual(flips, { k: 2, n: 4, rate: 0.5, wilson_95: wilson(2, 4) });
  });
});

describe("paired tests", () => {
  const first = [true, true, true, false, false, true, false];
  const second = [true, false, false, true, false, false, false];

  test("pairedTable builds the 2x2 table", () => {
    assert.deepEqual(pairedTable(first, second), { a: 1, b: 3, c: 1, d: 2 });
    assert.throws(() => pairedTable([true], []), /1 first codes but 0 second codes/);
  });

  test("mcnemar, newcombe and noninferiority use the table's cells", () => {
    const t = pairedTable(first, second);
    assert.deepEqual(pairedTests.mcnemar(t), mcnemarTwoSided(3, 1));
    assert.deepEqual(pairedTests.newcombe(t), newcombePaired(1, 3, 1, 2));
    assert.deepEqual(pairedTests.noninferiority(t, -0.1), { tango_95: tangoCi(3, 1, 7), p: tangoNonInferiorityP(3, 1, 7, -0.1), margin: -0.1 });
  });
});

describe("agreement", () => {
  test("Cohen kappa over two code vectors", () => {
    const x = [true, true, false, false, true], y = [true, false, false, false, true];
    assert.deepEqual(agreement.cohen_kappa(x, y), cohenKappa(x.map((v, i) => [v, y[i]])));
  });

  test("Fleiss kappa over units of rater codes", () => {
    const k = agreement.fleiss_kappa([[true, true, true], [false, false, false], [true, true, false], [true, false, false]]);
    assert.ok(Math.abs(k - 1 / 3) < 1e-12);
    assert.throws(() => agreement.fleiss_kappa([[true, false], [true]]), /same number of raters/);
  });
});

describe("lookup and groupBy", () => {
  test("lookup returns a registered function by name", () => {
    assert.equal(lookup("metrics", "catch_rate"), metrics.catch_rate);
    assert.equal(lookup("reducers", "majority_vote"), reducers.majority_vote);
    assert.equal(lookup("pairedTests", "newcombe"), pairedTests.newcombe);
    assert.equal(lookup("agreement", "fleiss_kappa"), agreement.fleiss_kappa);
  });

  test("an unknown name throws with the valid names", () => {
    assert.throws(() => lookup("metrics", "precision"), /unknown metrics name "precision"; valid: miss_rate, false_alarm_rate, catch_rate, youden_j, balanced_accuracy, cost_summary, cost_per_catch/);
    assert.throws(() => lookup("reducers", "toString"), /unknown reducers name "toString"; valid: majority_vote, flip_rate/);
  });

  test("groupBy groups rows by column values in first-seen order", () => {
    const rows = [{ model: "opus", effort: "high", v: 1 }, { model: "haiku", effort: "high", v: 2 }, { model: "opus", effort: "high", v: 3 }, { model: "opus", effort: "low", v: 4 }];
    assert.deepEqual(groupBy(rows, ["model", "effort"]).map((g) => [g.key, g.rows.map((r) => r.v)]), [
      [{ model: "opus", effort: "high" }, [1, 3]],
      [{ model: "haiku", effort: "high" }, [2]],
      [{ model: "opus", effort: "low" }, [4]],
    ]);
    assert.throws(() => groupBy(rows, ["arm"]), /no column "arm"/);
  });
});
