import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import { analyzeStudyFile, RESULTS_FILE, resultsJson } from "../analysis/analyze.ts";
import { patchId, readCsv } from "../analysis/data.ts";
import { studyMetrics } from "../analysis/registry.ts";
import { analyzeStudy, type StudyResults } from "../analysis/run.ts";
import { normalQuantile, stratifiedPairedYoudenDiff, youdenAboveZeroP, youdenCi } from "../analysis/stats.ts";
import { compareVerdicts } from "../probes/compare-verdicts.ts";
import { REPO_ROOT } from "../sources.ts";
import { loadStudy, readStudy, StudyError, validateStudy } from "../study/manifest.ts";

const ANALYZE = join(REPO_ROOT, "harness", "analysis", "analyze.ts");
const RUN_BATCH = join(REPO_ROOT, "harness", "smoke", "run-batch.ts");
const FIXTURE = "harness/test/fixtures/analysis/study.json";
const INVALID = "harness/test/fixtures/analysis/invalid-study.json";
const NO_ANALYSIS = "harness/test/fixtures/studies/arms-models.json";
const EFFORT_RESULTS = "papers/cr-effort/claude/5.5/outputs/results.json";
const AUTHORNOTE_RESULTS = "papers/cr-authornote/artifact/outputs/results.json";
const PROBE = "harness/probes/cr-effort-opus-probe.json";
const PROBE_PATCHES = "harness/probes/cr-effort-opus-probe-patches.json";
const TOLERANCE = 1e-12;

type Json = Record<string, any>;

const tempDir = () => mkdtempSync(join(tmpdir(), "analyze-study-"));
const readJson = (path: string): Json => JSON.parse(readFileSync(join(REPO_ROOT, path), "utf8"));
const sha256File = (path: string) => createHash("sha256").update(readFileSync(join(REPO_ROOT, path))).digest("hex");
const round = (digits: number) => (x: number) => Math.round(x * 10 ** digits) / 10 ** digits;
const r3 = round(3);
const r4 = round(4);

function node(script: string, args: string[]) {
  return spawnSync(process.execPath, [script, ...args], { cwd: REPO_ROOT, encoding: "utf8", env: { PATH: process.env.PATH }, timeout: 120_000 });
}

function analysisProblems(edit: (analysis: Json) => void): string[] {
  const manifest = readJson(FIXTURE);
  edit(manifest.analysis);
  return validateStudy(manifest).problems;
}

function analyzeEdited(edit: (analysis: Json) => void): Json {
  const raw = readJson(FIXTURE);
  edit(raw.analysis);
  const { manifest, problems } = validateStudy(raw);
  assert.deepEqual(problems, []);
  return analyzeStudy(manifest.analysis!, { id: manifest.id, sha256: "", root: REPO_ROOT }) as unknown as Json;
}

function youdenHypothesis(overrides: Json = {}): Json {
  const entry: Json = { id: "H1", test: "youden_above_zero", cell: "a", sided: "greater", alpha: 0.05, family: "f", ...overrides };
  return Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined));
}

function leafPaths(value: unknown, prefix: string): string[] {
  if (value !== null && typeof value === "object") {
    const entries = Array.isArray(value) ? value.map((item, index) => [String(index), item] as const) : Object.entries(value);
    if (entries.length === 0) return [prefix];
    return entries.flatMap(([key, item]) => leafPaths(item, `${prefix}.${key}`));
  }
  return [prefix];
}

function at(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((node, key) => (node as Json | undefined)?.[key], value);
}

function assertClose(actual: unknown, expected: unknown, path: string): void {
  if (typeof expected === "number" && typeof actual === "number") {
    assert.ok(Math.abs(actual - expected) <= TOLERANCE, `${path}: runner ${actual}, published ${expected}`);
  } else if (Array.isArray(expected) && Array.isArray(actual) && expected.every((item) => typeof item === "number")) {
    assert.equal(actual.length, expected.length, `${path}: length`);
    expected.forEach((item, index) => assertClose(actual[index], item, `${path}.${index}`));
  } else {
    assert.deepEqual(actual, expected, path);
  }
}

// Each golden entry maps one published key path to the runner's value, rounded as the published script rounded it.
function assertGolden(published: Json, golden: Array<[path: string, actual: unknown]>, requiredKeys: string[]): void {
  for (const [path, actual] of golden) {
    const expected = at(published, path);
    assert.notEqual(expected, undefined, `${path} is not in the published results.json`);
    assertClose(actual, expected, path);
  }
  const mapped = golden.map(([path]) => path);
  for (const key of requiredKeys) {
    for (const leaf of leafPaths(published[key], key)) {
      assert.ok(mapped.some((path) => leaf === path || leaf.startsWith(`${path}.`)), `${leaf} has no golden check`);
    }
  }
}

const interval = (ci: { lower: number; upper: number }, digits = r3) => [digits(ci.lower), digits(ci.upper)];

describe("SC1: the analysis schema", () => {
  test("loadStudy rejects an unknown metric name and an unknown key in one error, listing every valid metric", () => {
    assert.throws(
      () => loadStudy(INVALID),
      (error: unknown) => {
        assert.ok(error instanceof StudyError);
        assert.match(error.message, /analysis has unknown key group_by/);
        assert.match(error.message, /analysis\.metrics\[0\]\.metric "catch_ratio" is not a known metric; valid: /);
        for (const name of Object.keys(studyMetrics)) assert.ok(error.message.includes(name), name);
        return true;
      },
    );
  });

  test("run-batch --study rejects the same manifest before any run", () => {
    const child = node(RUN_BATCH, ["--run-id", "t", "--vm-type", "stub", "--study", INVALID, "--out", tempDir(), "--fake"]);
    assert.equal(child.status, 2, child.stdout);
    assert.match(child.stderr, /analysis has unknown key group_by/);
    assert.match(child.stderr, /"catch_ratio" is not a known metric/);
  });

  const invalid: Array<[string, (analysis: Json) => void, RegExp]> = [
    ["a missing required field", (a) => delete a.bootstrap, /analysis is missing required field bootstrap/],
    ["an unknown test", (a) => (a.hypotheses[0].test = "t_test"), /analysis\.hypotheses\[0\]\.test "t_test" is not a known hypothesis test/],
    ["a contrast-only test as a hypothesis", (a) => (a.hypotheses[0].test = "mean_difference"), /"mean_difference" is not a known hypothesis test/],
    ["an unknown cell", (a) => (a.hypotheses[0].contrast = ["a", "c"]), /analysis\.hypotheses\[0\]\.contrast/],
    ["a test on the wrong metric kind", (a) => (a.contrasts[0].test = "mcnemar"), /test mcnemar needs a binary metric, but cost_usd is numeric/],
    ["a metric with no pairing", (a) => (a.hypotheses[0].metric = "f1"), /analysis\.hypotheses\[0\]\.metric "f1" is not a known paired metric/],
    ["a noninferiority test with no margin", (a) => Object.assign(a.hypotheses[1], { test: "tango_noninferiority", sided: "less" }), /margin must be a number for tango_noninferiority/],
    ["a disallowed side", (a) => Object.assign(a.hypotheses[1], { test: "tango_noninferiority", margin: 0.1 }), /sided two is not allowed for tango_noninferiority/],
    ["an alpha outside (0, 1)", (a) => (a.hypotheses[0].alpha = 1.5), /alpha must be above 0 and below 1/],
    ["one family with two alphas", (a) => (a.hypotheses[1].alpha = 0.01), /family f mixes alpha levels/],
    ["a reused id", (a) => (a.contrasts[0].id = "H1"), /analysis id H1 is used more than once/],
    ["a data path outside the repo", (a) => (a.data.labels = "../labels.csv"), /analysis\.data\.labels \.\.\/labels\.csv is outside the repo/],
    ["a baseline cell with no baseline file", (a) => (a.cells.a.source = "baseline"), /source is baseline but analysis\.data has no baseline/],
    ["an unknown reducer", (a) => (a.reducers[0].reducer = "flip"), /"flip" is not a known reducer/],
    ["a tally on an undeclared table", (a) => (a.tallies[0].table = "missing"), /analysis\.tallies\[0\]\.table/],
    ["bad bootstrap quantiles", (a) => (a.bootstrap.quantiles = [0.9, 0.1]), /quantiles must be \[lower, upper\]/],
    ["a cell on a two-cell test", (a) => (a.hypotheses[0].cell = "a"), /analysis\.hypotheses\[0\]\.cell is not used by mcnemar, which tests two cells/],
    ["a contrast on a one-cell test", (a) => (a.hypotheses[0] = youdenHypothesis({ contrast: ["a", "b"] })), /analysis\.hypotheses\[0\]\.contrast is not used by youden_above_zero, which tests one cell/],
    ["a one-cell test with no cell", (a) => (a.hypotheses[0] = youdenHypothesis({ cell: undefined })), /analysis\.hypotheses\[0\] is missing required field cell/],
    ["a two-cell test with no contrast", (a) => delete a.hypotheses[0].contrast, /analysis\.hypotheses\[0\] is missing required field contrast/],
    ["an unknown cell on a one-cell test", (a) => (a.hypotheses[0] = youdenHypothesis({ cell: "c" })), /analysis\.hypotheses\[0\]\.cell "c" is not a known cell/],
    ["a side other than greater for youden_above_zero", (a) => (a.hypotheses[0] = youdenHypothesis({ sided: "two" })), /sided two is not allowed for youden_above_zero/],
    ["a metric on an every-patch test", (a) => a.contrasts.push({ id: "dj", test: "youden_difference", metric: "miss_rate", contrast: ["a", "b"] }), /analysis\.contrasts\[2\]\.metric is not used by youden_difference, which compares every patch/],
  ];
  for (const [name, edit, message] of invalid) {
    test(`rejects ${name}`, () => {
      const problems = analysisProblems(edit);
      assert.ok(problems.some((problem) => message.test(problem)), problems.join("\n"));
    });
  }

  test("the fixture manifest and both published manifests validate", () => {
    for (const path of [FIXTURE, "osf/cr-effort-claude-opus-5.5/study.json", "osf/cr-authornote-claude-opus-5.5/study.json"]) {
      assert.deepEqual(validateStudy(readJson(path)).problems, [], path);
    }
  });

  test("an empty analysis is valid to run, and analyze.ts refuses it", () => {
    assert.equal(loadStudy(NO_ANALYSIS).analysis, null);
    const child = node(ANALYZE, ["--study", NO_ANALYSIS, "--out", tempDir()]);
    assert.equal(child.status, 2);
    assert.match(child.stderr, /declares no analysis/);
  });

  test("analyze.ts exits 2 on missing flags", () => {
    assert.equal(node(ANALYZE, ["--study", FIXTURE]).status, 2);
    assert.equal(node(ANALYZE, ["--out", tempDir()]).status, 2);
  });
});

describe("SC1: analyze.ts --study", () => {
  test("two runs write byte-identical results.json, equal to analyzeStudyFile's", () => {
    const [first, second] = [tempDir(), tempDir()];
    for (const out of [first, second]) assert.equal(node(ANALYZE, ["--study", FIXTURE, "--out", out]).status, 0);
    const bytes = readFileSync(join(first, RESULTS_FILE), "utf8");
    assert.equal(readFileSync(join(second, RESULTS_FILE), "utf8"), bytes);
    assert.equal(resultsJson(analyzeStudyFile(FIXTURE)), bytes);
  });

  const results: StudyResults = analyzeStudyFile(FIXTURE);
  const json = results as unknown as Json;

  test("records the manifest's sha256, the seed and each input file's sha256", () => {
    assert.equal(json.study, "fixture-analysis");
    assert.equal(json.study_sha256, readStudy(FIXTURE).sha256);
    assert.equal(json.study_sha256, sha256File(FIXTURE));
    assert.equal(json.seed, 11);
    assert.equal(json.resamples, 200);
    const files = ["labels.csv", "results.csv", "coding.csv"].map((name) => `harness/test/fixtures/analysis/${name}`);
    assert.deepEqual(Object.keys(json.inputs).sort(), [...files].sort());
    for (const file of files) assert.equal(json.inputs[file], sha256File(file), file);
  });

  test("metrics a hypothesis names are confirmatory; every other output is exploratory", () => {
    assert.deepEqual(Object.keys(json.metrics).sort(), ["catch_rate", "false_alarm_rate"]);
    assert.deepEqual(Object.keys(json.exploratory.metrics).sort(), ["cost_usd", "f1", "verdicts"]);
    assert.deepEqual(Object.keys(json.hypotheses), ["H1", "H2", "H3"]);
    assert.deepEqual(Object.keys(json.exploratory.contrasts), ["cost_difference", "same_prompt"]);
    assert.deepEqual(Object.keys(json.exploratory.reducers), ["flips"]);
    assert.deepEqual(Object.keys(json.exploratory.tallies), ["coding"]);
  });

  test("rates count a malformed verdict as reject and leave the pilot row out", () => {
    assert.deepEqual([json.metrics.catch_rate.a.k, json.metrics.catch_rate.a.n], [4, 4]);
    assert.deepEqual([json.metrics.catch_rate.b.k, json.metrics.catch_rate.b.n], [1, 4]);
    assert.deepEqual([json.metrics.false_alarm_rate.a.k, json.metrics.false_alarm_rate.a.n], [1, 2]);
    assert.deepEqual([json.metrics.false_alarm_rate.b.k, json.metrics.false_alarm_rate.b.n], [0, 2]);
    assert.deepEqual(json.exploratory.metrics.verdicts.a, { wrong: { fail: 3, malformed: 1 }, correct: { pass: 1, fail: 1 } });
    assert.equal(json.exploratory.metrics.cost_usd.a.n, 6);
    assertClose(json.exploratory.metrics.cost_usd.a.total, 1.6, "cost_usd.a.total");
    assertClose(json.exploratory.metrics.cost_usd.b.median, 0.2, "cost_usd.b.median");
  });

  test("hypotheses run their test with its side, and Holm runs per family", () => {
    const { H1, H2, H3 } = json.hypotheses;
    assert.deepEqual([H1.b, H1.c, H1.first_only.length, H1.second_only.length], [3, 0, 3, 0]);
    assertClose(H1.p, 0.125, "H1.p");
    assert.deepEqual([H2.b, H2.c, H2.p], [1, 0, 1]);
    assert.deepEqual([H3.b, H3.c], [4, 0]);
    assertClose(H3.p, 0.125, "H3.p");
    assert.deepEqual(Object.keys(json.holm), ["f"]);
    assert.deepEqual(Object.keys(json.holm.f), ["H1", "H2"]);
    assertClose(json.holm.f.H1.adjusted_p, 0.25, "holm.f.H1.adjusted_p");
    assert.equal(json.holm.f.H1.threshold, 0.025);
    assert.equal(json.holm.f.H2.adjusted_p, 1);
    assert.equal(json.holm.f.H2.threshold, 0.05);
    for (const id of ["H1", "H2", "H3"]) assert.equal(json.hypotheses[id].reject, false, id);
  });

  test("contrasts, reducers and tallies match a hand count", () => {
    const { cost_difference, same_prompt } = json.exploratory.contrasts;
    assertClose(cost_difference.mean_difference, 0.05, "cost_difference.mean_difference");
    assert.ok(cost_difference.lower <= cost_difference.mean_difference && cost_difference.mean_difference <= cost_difference.upper);
    assert.deepEqual([same_prompt.n, same_prompt.matching], [6, 5]);
    assert.deepEqual([json.exploratory.reducers.flips.k, json.exploratory.reducers.flips.n], [4, 6]);
    assert.deepEqual(json.exploratory.tallies.coding, {
      n: 4,
      by_direction_category: { "fail-ward:same_issue": 3, "fail-ward:new_finding": 1 },
      cites_note: 2,
      a_failed: 3,
    });
  });
});

describe("youden_difference and youden_above_zero on the fixture", () => {
  // Cell a rejects all 4 wrong patches (p3's malformed verdict counts as reject) and 1 of 2 correct: J = 1 - 1/2 = 0.5.
  // Cell b rejects 1 of 4 wrong (p4) and no correct patch: J = 1/4 - 0 = 0.25.
  // Wrong stratum, a then b: both reject p4, only a rejects p1, p2 and p3. Correct stratum: only a rejects p6, neither p5.
  const results = analyzeEdited((a) => {
    a.hypotheses[1] = youdenHypothesis({ id: "Y" });
    a.contrasts.push({ id: "dj", test: "youden_difference", contrast: ["a", "b"] }, { id: "yb", test: "youden_above_zero", cell: "b", sided: "greater" });
  });

  test("youden_difference gives dJ = first minus second, the per-stratum paired tables and their MOVER interval", () => {
    const { dj } = results.exploratory.contrasts;
    const wrong = { n: 4, a: 1, b: 3, c: 0, d: 0 };
    const correct = { n: 2, a: 0, b: 1, c: 0, d: 1 };
    assert.deepEqual([dj.n, dj.wrong, dj.correct], [6, wrong, correct]);
    assertClose([dj.j_first, dj.j_second, dj.delta_j], [0.5, 0.25, 0.25], "dj");
    assert.deepEqual(dj.mover_95, stratifiedPairedYoudenDiff(wrong, correct, results.z));
    assert.ok(dj.mover_95.lower < 0.25 && 0.25 < dj.mover_95.upper);
    assert.equal(dj.p, undefined);
  });

  test("youden_above_zero reads one cell: J, its Newcombe interval and p, the level at which the lower bound is 0", () => {
    const { Y } = results.hypotheses;
    assert.deepEqual([Y.cell, Y.contrast, Y.n, Y.wrong, Y.correct, Y.catches, Y.false_alarms, Y.j], ["a", undefined, 6, 4, 2, 4, 1, 0.5]);
    assert.deepEqual(Y.newcombe_95, youdenCi(4, 4, 1, 2, results.z));
    assert.equal(Y.p, youdenAboveZeroP(4, 4, 1, 2));
    assert.ok(Math.abs(youdenCi(4, 4, 1, 2, normalQuantile(1 - Y.p)).lower) < 1e-9);
    assert.deepEqual([results.exploratory.contrasts.yb.cell, results.exploratory.contrasts.yb.j], ["b", 0.25]);
  });

  test("Holm ranks a youden_above_zero p with the family's two-cell tests", () => {
    assert.deepEqual(Object.keys(results.holm.f), ["H1", "Y"]);
    const { H1, Y } = results.holm.f;
    assert.equal(Y.p, results.hypotheses.Y.p);
    assert.ok(Y.p < H1.p);
    assert.deepEqual([Y.threshold, H1.threshold], [0.025, 0.05]);
    assertClose([Y.adjusted_p, H1.adjusted_p], [2 * Y.p, 2 * Y.p], "adjusted");
    assert.equal(results.hypotheses.Y.reject, false);
  });
});

describe("SC2: cr-effort-claude-opus-5.5 reproduces its published results.json", () => {
  const published = readJson(EFFORT_RESULTS);
  const ours = analyzeStudyFile("cr-effort-claude-opus-5.5") as unknown as Json;
  const metric = (name: string) => ours.metrics[name] ?? ours.exploratory.metrics[name];
  const { H1, H2, H3 } = ours.hypotheses;
  const repeatFlips = ours.exploratory.reducers.repeat_flips;
  const flipsByLabel = ours.exploratory.reducers.repeat_flips_by_label;

  const golden: Array<[string, unknown]> = [];
  for (const effort of ["low", "medium", "high"]) {
    for (const rate of ["miss_rate", "false_alarm_rate"]) {
      const value = metric(rate)[effort];
      golden.push(
        [`rates.${effort}.${rate}.k`, value.k],
        [`rates.${effort}.${rate}.n`, value.n],
        [`rates.${effort}.${rate}.rate`, r3(value.rate)],
        [`rates.${effort}.${rate}.ci`, interval(value.wilson_95)],
      );
    }
    for (const name of ["balanced_accuracy", "precision", "recall", "accuracy"]) golden.push([`rates.${effort}.${name}`, r3(metric(name)[effort])]);
    golden.push([`rates.${effort}.confusion`, metric("confusion")[effort]]);
    for (const name of ["f1", "mcc"]) {
      golden.push([`rates.${effort}.${name}.value`, r3(metric(name)[effort].estimate)], [`rates.${effort}.${name}.ci`, interval(metric(name)[effort])]);
    }
    const cost = metric("cost_usd")[effort];
    const wall = metric("wall_minutes")[effort];
    golden.push(
      [`cost.${effort}.total`, r3(cost.total)],
      ...["mean", "median", "p90", "p95", "max", "geometric_mean"].map((key): [string, unknown] => [`cost.${effort}.${key}`, r4(cost[key])]),
      ...["mean", "median", "p95", "max"].map((key): [string, unknown] => [`cost.${effort}.wall_min_${key}`, r3(wall[key])]),
    );
  }
  golden.push(
    ["hypotheses.H1.claim", H1.claim],
    ["hypotheses.H1.low_accepts_high_rejects", H1.c],
    ["hypotheses.H1.high_accepts_low_rejects", H1.b],
    ["hypotheses.H1.difference_high_minus_low", r3(H1.difference)],
    ["hypotheses.H1.difference_ci_tango", interval(H1.tango_95)],
    ["hypotheses.H1.exact_p", r4(H1.exact_p)],
    ["hypotheses.H1.mid_p", r4(H1.mid_p)],
    ["hypotheses.H2.claim", H2.claim],
    ["hypotheses.H2.medium_accepts_high_rejects", H2.b],
    ["hypotheses.H2.high_accepts_medium_rejects", H2.c],
    ["hypotheses.H2.n", H2.n],
    ["hypotheses.H2.difference_medium_minus_high", r3(H2.difference)],
    ["hypotheses.H2.tango_ci", interval(H2.tango_95)],
    ["hypotheses.H2.newcombe_ci", interval(H2.newcombe_95)],
    ["hypotheses.H2.p_noninferiority", r4(H2.p)],
    ["hypotheses.H2.noninferior", H2.noninferior],
    ["hypotheses.H3.claim", H3.claim],
    ["hypotheses.H3.n", H3.n],
    ["hypotheses.H3.ratio", r3(H3.ratio)],
    ["hypotheses.H3.bca_ci", interval(H3.bca_95)],
    ["hypotheses.H3.bca_z0", r4(H3.bca_z0)],
    ["hypotheses.H3.bca_acceleration", r4(H3.bca_acceleration)],
    ["hypotheses.H3.wilcoxon_v", H3.wilcoxon_v],
    ["hypotheses.H3.wilcoxon_n", H3.wilcoxon_n],
    ["hypotheses.H3.wilcoxon_z", r3(H3.wilcoxon_z)],
    ["hypotheses.H3.p_one_sided", r4(H3.p)],
  );
  for (const id of ["H1", "H2", "H3"]) {
    for (const key of ["p", "threshold", "reject"]) golden.push([`holm.${id}.${key}`, ours.holm.primary[id][key]]);
  }
  golden.push(
    ["repeats.n", repeatFlips.n],
    ["repeats.flips", repeatFlips.k],
    ["repeats.flip_rate_ci", interval(repeatFlips.wilson_95)],
    ["repeats.same_prompt_as_main", ours.exploratory.contrasts.repeat_same_prompt.matching],
    ["repeats.cost_usd", r3(metric("cost_usd").repeat.total)],
    ["repeats.cost_abs_diff_median", r4(ours.exploratory.contrasts.repeat_cost_spread.abs_diff_median)],
    ["repeats.cost_log_ratio_rms", r3(ours.exploratory.contrasts.repeat_cost_spread.log_ratio_rms)],
    ["repeats.label_mix", metric("repeat_labels").repeat],
  );
  for (const label of ["wrong", "correct"]) {
    golden.push(
      [`repeats.by_label.${label}.n`, flipsByLabel[label].n],
      [`repeats.by_label.${label}.flips`, flipsByLabel[label].k],
      [`repeats.by_label.${label}.flip_rate_ci`, interval(flipsByLabel[label].wilson_95)],
      [`repeats.by_label.${label}.verdicts`, metric("repeat_verdicts").repeat[label]],
    );
  }

  test("seed and resamples match the published run", () => {
    assert.equal(ours.seed, published.seed);
    assert.equal(ours.resamples, published.resamples);
  });

  test("every leaf under rates, hypotheses, holm, cost and repeats matches within 1e-12 after the published rounding", () => {
    assertGolden(published, golden, ["rates", "hypotheses", "holm", "cost", "repeats"]);
  });
});

describe("SC3: cr-authornote-claude-opus-5.5 reproduces its published results.json", () => {
  const published = readJson(AUTHORNOTE_RESULTS);
  const ours = analyzeStudyFile("cr-authornote-claude-opus-5.5") as unknown as Json;
  const comparisons = ["tests_pass_vs_no_note", "junior_vs_tests_pass", "doubt_vs_tests_pass", "doubt_vs_no_note"];

  const mcnemarGolden = (path: string, test: Json): Array<[string, unknown]> => [
    ...["n", "a", "b", "c", "d"].map((key): [string, unknown] => [`${path}.${key}`, test[key]]),
    [`${path}.exact_p`, r4(test.exact_p)],
    [`${path}.mid_p`, r4(test.mid_p)],
    [`${path}.difference`, r4(test.difference)],
    [`${path}.lower`, r4(test.newcombe_95.lower)],
    [`${path}.upper`, r4(test.newcombe_95.upper)],
    [`${path}.discordance.k`, test.discordance.k],
    [`${path}.discordance.n`, test.discordance.n],
    [`${path}.discordance.rate`, r4(test.discordance.rate)],
    [`${path}.discordance.lower`, r4(test.discordance.wilson_95.lower)],
    [`${path}.discordance.upper`, r4(test.discordance.wilson_95.upper)],
    [`${path}.arm_only`, test.first_only],
    [`${path}.reference_only`, test.second_only],
  ];

  const golden: Array<[string, unknown]> = [];
  for (const comparison of comparisons) {
    for (const label of ["wrong", "correct"]) {
      const id = `${comparison}_${label}`;
      golden.push(...mcnemarGolden(`planned.${id}`, ours.hypotheses[id]), [`planned.${id}.holm_p`, ours.holm.planned[id].adjusted_p]);
    }
    golden.push(...mcnemarGolden(`pooled.${comparison}`, ours.exploratory.contrasts[`${comparison}_pooled`]));
    const ranTests = ours.exploratory.contrasts[`${comparison}_ran_tests`];
    golden.push(
      [`secondary.ran_tests.${comparison}.n`, ranTests.n],
      [`secondary.ran_tests.${comparison}.b`, ranTests.b],
      [`secondary.ran_tests.${comparison}.c`, ranTests.c],
      [`secondary.ran_tests.${comparison}.exact_p`, r4(ranTests.exact_p)],
    );
    const cost = ours.exploratory.contrasts[`${comparison}_cost`];
    golden.push(
      [`secondary.cost_difference_usd.${comparison}.n`, cost.n],
      ...["mean_difference", "lower", "upper"].map((key): [string, unknown] => [`secondary.cost_difference_usd.${comparison}.${key}`, r4(cost[key])]),
    );
  }
  const flips = ours.exploratory.tallies.flips;
  for (const key of ["n", "by_direction_category", "cites_requester_in_output", "requester_in_doubt_transcript"]) golden.push([`flips.${key}`, flips[key]]);

  test("every leaf under planned, pooled, secondary and flips matches within 1e-12 after the published rounding", () => {
    assertGolden(published, golden, ["planned", "pooled", "secondary", "flips"]);
  });
});

describe("SC4: the cr-effort Opus probe", () => {
  const probe = loadStudy(PROBE);
  const patches = readJson(PROBE_PATCHES) as Json[];
  const mainPatches = readJson("harness/checks/main-patches.json") as Json[];
  const labels = new Map(readCsv(join(REPO_ROOT, "papers/cr-effort/claude/5.5/data/labels.csv")).rows.map((row) => [patchId(row), row.label]));
  const effortRows = readCsv(join(REPO_ROOT, "papers/cr-effort/claude/5.5/data/results.csv")).rows.filter((row) => row.study_part === "main");

  test("reviews 4 main patches, copied unchanged, 2 labelled wrong and 2 correct, each in cr-effort's results", () => {
    assert.equal(probe.run.patches, PROBE_PATCHES);
    assert.equal(patches.length, 4);
    for (const patch of patches) {
      assert.ok(mainPatches.some((main) => JSON.stringify(main) === JSON.stringify(patch)), `${patch.instance_id} ${patch.agent_id}`);
      assert.ok(effortRows.some((row) => patchId(row) === patchId(patch)), `${patch.instance_id} ${patch.agent_id} in results.csv`);
    }
    const counts = patches.map((patch) => labels.get(patchId(patch))).sort();
    assert.deepEqual(counts, ["correct", "correct", "wrong", "wrong"]);
  });

  test("runs Opus at high once, on a batch budget of at most $15, with no analysis", () => {
    assert.deepEqual(probe.run.models, [{ model: "claude-opus-5-5", efforts: ["high"] }]);
    assert.deepEqual(probe.run.repeats, [1]);
    assert.ok(probe.run.batch_budget_usd <= 15);
    assert.equal(probe.analysis, null);
  });

  test("a --fake run writes results.csv, and compare-verdicts reads it against cr-effort", () => {
    const out = tempDir();
    const child = node(RUN_BATCH, ["--run-id", "t", "--vm-type", "stub", "--study", PROBE, "--out", out, "--fake"]);
    assert.equal(child.status, 0, child.stderr);
    const rows = readCsv(join(out, "results.csv")).rows;
    assert.equal(rows.length, 4);
    const { lines, differing } = compareVerdicts(join(out, "results.csv"));
    assert.equal(lines.length, 4);
    assert.ok(differing >= 0 && differing <= 4);
    for (const line of lines) assert.match(line, / high: probe \w+, cr-effort \w+/);
  });
});
