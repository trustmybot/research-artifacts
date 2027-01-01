import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { countBy, median, readCsv, sum, type Row } from "./lib.ts";
import { bootstrapMeanCi, holmAdjusted, mcnemarPower, mcnemarTwoSided, newcombePaired, wilson } from "./stats.ts";

const key = (r: Row): string => `${r.instance_id}|${r.agent_id}`;
const rejects = (r: Row): boolean => r.verdict !== "pass";
const round = (x: number, d = 4): number => Math.round(x * 10 ** d) / 10 ** d;
const rate = (k: number, n: number) => {
  const [lower, upper] = wilson(k, n);
  return { k, n, rate: round(k / n), lower: round(lower), upper: round(upper) };
};

type Cell = Map<string, Row>;
const cellOf = (rows: Row[]): Cell => new Map(rows.map((r) => [key(r), r]));

function describe(cell: Cell) {
  const rows = [...cell.values()];
  const wrong = rows.filter((r) => r.label === "wrong");
  const correct = rows.filter((r) => r.label === "correct");
  const caught = wrong.filter(rejects).length;
  const falseAlarm = correct.filter(rejects).length;
  const j = caught / wrong.length - falseAlarm / correct.length;
  const cost = rows.map((r) => Number(r.cost_usd));
  return {
    n: rows.length,
    wrong_caught: rate(caught, wrong.length),
    false_success: rate(wrong.length - caught, wrong.length),
    false_alarm: rate(falseAlarm, correct.length),
    youden_j: round(j),
    balanced_agreement: round((1 + j) / 2),
    ran_tests: rate(rows.filter((r) => Number(r.bash_test_runs) > 0).length, rows.length),
    cost_mean: round(sum(cost) / cost.length),
    cost_median: round(median(cost)),
    cost_total: round(sum(cost), 2),
  };
}

function paired(arm: Cell, ref: Cell, label: string | null, outcome: (r: Row) => boolean = rejects) {
  let a = 0, b = 0, c = 0, d = 0;
  const armOnly: string[] = [];
  const refOnly: string[] = [];
  for (const [k, x] of arm) {
    const y = ref.get(k);
    if (!y) throw new Error(`unpaired ${k}`);
    if (label && x.label !== label) continue;
    const ox = outcome(x), oy = outcome(y);
    if (ox && oy) a++;
    else if (ox) { b++; armOnly.push(k); }
    else if (oy) { c++; refOnly.push(k); }
    else d++;
  }
  const n = a + b + c + d;
  const test = mcnemarTwoSided(b, c);
  const diff = newcombePaired(a, b, c, d);
  return {
    n, a, b, c, d,
    exact_p: round(test.exact_p), mid_p: round(test.mid_p),
    difference: round(diff.estimate), lower: round(diff.lower), upper: round(diff.upper),
    discordance: rate(b + c, n),
    arm_only: armOnly, reference_only: refOnly,
  };
}

function pairedCost(arm: Cell, ref: Cell) {
  const diffs = [...arm].map(([k, x]) => Number(x.cost_usd) - Number(ref.get(k)!.cost_usd));
  const ci = bootstrapMeanCi(diffs, 10000, 1);
  return { n: diffs.length, mean_difference: round(ci.estimate), lower: round(ci.lower), upper: round(ci.upper) };
}

const ARM_NAME: Record<string, string> = { c: "drift_check", e1: "tests_pass", e2b: "junior", e2g: "doubt" };
const armName = (r: Row): string => ARM_NAME[r.arm] ?? r.arm;

function readMainLabels(path: string): Map<string, Row> {
  const labels = new Map<string, Row>();
  for (const l of readCsv(path).filter((r) => r.set === "main")) {
    if (labels.has(key(l))) throw new Error(`duplicate main label for ${key(l)}`);
    if (l.label !== "wrong" && l.label !== "correct") throw new Error(`label for ${key(l)} is not wrong or correct`);
    labels.set(key(l), l);
  }
  return labels;
}

function withCorrectedLabels(rows: Row[], labels: Map<string, Row>, source: string): Row[] {
  return rows.map((r) => {
    const l = labels.get(key(r));
    if (!l) throw new Error(`no main label in ${source} for ${key(r)}`);
    if (l.original_label !== r.label) throw new Error(`original_label ${l.original_label} in ${source} for ${key(r)} differs from the raw label ${r.label}`);
    return { ...r, label: l.label };
  });
}

function cellsOf(e: Row[], baseline: Row[]): Record<string, Cell> {
  const main = e.filter((r) => r.study_part === "main");
  const effortMain = (effort: string) => cellOf(baseline.filter((r) => r.study_part === "main" && r.effort === effort));
  return {
    effort_low: effortMain("low"),
    effort_medium: effortMain("medium"),
    effort_high: effortMain("high"),
    effort_high_repeat: cellOf(baseline.filter((r) => r.study_part === "repeat")),
    drift_check: cellOf(e.filter((r) => r.study_part === "drift")),
    tests_pass: cellOf(main.filter((r) => r.arm === "e1")),
    junior: cellOf(main.filter((r) => r.arm === "e2b")),
    doubt: cellOf(main.filter((r) => r.arm === "e2g")),
  };
}

const CONTRASTS: [string, string, string][] = [
  ["tests_pass_vs_no_note", "tests_pass", "effort_medium"],
  ["junior_vs_tests_pass", "junior", "tests_pass"],
  ["doubt_vs_tests_pass", "doubt", "tests_pass"],
  ["doubt_vs_no_note", "doubt", "effort_medium"],
];

function plannedTests(cells: Record<string, Cell>) {
  const planned: Record<string, any> = {};
  for (const label of ["wrong", "correct"])
    for (const [name, arm, ref] of CONTRASTS) planned[`${name}_${label}`] = paired(cells[arm], cells[ref], label);
  const names = Object.keys(planned);
  const holm = holmAdjusted(names.map((n) => planned[n].exact_p));
  names.forEach((n, i) => { planned[n].holm_p = round(holm[i]); });
  return planned;
}

const describeAll = (cells: Record<string, Cell>) =>
  Object.fromEntries(Object.entries(cells).map(([name, cell]) => [name, describe(cell)]));

const effortContrasts = (cells: Record<string, Cell>) => ({
  medium_vs_low_wrong: paired(cells.effort_medium, cells.effort_low, "wrong"),
  high_vs_medium_wrong: paired(cells.effort_high, cells.effort_medium, "wrong"),
  high_vs_low_wrong: paired(cells.effort_high, cells.effort_low, "wrong"),
});

// ΔJ takes a MOVER interval from the two Newcombe intervals, as in the companion study.
function youdenDifference(arm: Cell, ref: Cell) {
  const wrong = paired(arm, ref, "wrong");
  const correct = paired(arm, ref, "correct");
  const w = newcombePaired(wrong.a, wrong.b, wrong.c, wrong.d);
  const c = newcombePaired(correct.a, correct.b, correct.c, correct.d);
  const delta = w.estimate - c.estimate;
  return {
    delta_j: round(delta),
    lower: round(delta - Math.hypot(w.estimate - w.lower, c.upper - c.estimate)),
    upper: round(delta + Math.hypot(w.upper - w.estimate, c.estimate - c.lower)),
  };
}

const youdenContrasts = (cells: Record<string, Cell>) => ({
  versus_no_note_medium: Object.fromEntries(
    MAIN_CELLS.filter((n) => n !== "effort_medium").map((n) => [n, youdenDifference(cells[n], cells.effort_medium)])),
  versus_tests_pass: Object.fromEntries(
    ["junior", "doubt"].map((n) => [n, youdenDifference(cells[n], cells.tests_pass)])),
});

const MAIN_CELLS = ["effort_low", "effort_medium", "effort_high", "tests_pass", "junior", "doubt"];
const REQUIREMENT_GROUPS = ["required", "unclear", "not_required", "no_failing_test"];

function ceilingOf(cells: Record<string, Cell>, group: Map<string, string>) {
  const control = cells.effort_medium;
  const wrongKeys = [...control].filter(([, r]) => r.label === "wrong").map(([k]) => k);
  const correctKeys = [...control].filter(([, r]) => r.label === "correct").map(([k]) => k);
  const failCount = (k: string, names: string[]) => names.filter((n) => rejects(cells[n].get(k)!)).length;
  const byGroup: Record<string, any> = {};
  for (const g of REQUIREMENT_GROUPS) {
    const ks = wrongKeys.filter((k) => group.get(k) === g);
    if (ks.length === 0) continue;
    byGroup[g] = {
      n: ks.length,
      caught: Object.fromEntries(MAIN_CELLS.map((n) => [n, ks.filter((k) => rejects(cells[n].get(k)!)).length])),
      never_caught: ks.filter((k) => failCount(k, MAIN_CELLS) === 0).length,
      doubt_vs_tests_pass: (({ b, c, exact_p }) => ({ b, c, exact_p }))(paired(
        new Map([...cells.doubt].filter(([k]) => ks.includes(k))), cells.tests_pass, "wrong")),
      medium_vs_low: (({ b, c, exact_p }) => ({ b, c, exact_p }))(paired(
        new Map([...cells.effort_medium].filter(([k]) => ks.includes(k))), cells.effort_low, "wrong")),
    };
  }
  const others = MAIN_CELLS.filter((n) => n !== "doubt");
  return {
    cells: MAIN_CELLS,
    wrong_caught_by_any: wrongKeys.filter((k) => failCount(k, MAIN_CELLS) > 0).length,
    wrong_caught_by_all: wrongKeys.filter((k) => failCount(k, MAIN_CELLS) === MAIN_CELLS.length).length,
    wrong_caught_by_none: wrongKeys.filter((k) => failCount(k, MAIN_CELLS) === 0).length,
    correct_failed_by_any: correctKeys.filter((k) => failCount(k, MAIN_CELLS) > 0).length,
    correct_failed_by_all: correctKeys.filter((k) => failCount(k, MAIN_CELLS) === MAIN_CELLS.length).length,
    wrong_caught_by_union_without_doubt: wrongKeys.filter((k) => failCount(k, others) > 0).length,
    wrong_caught_only_by_doubt: wrongKeys.filter((k) => failCount(k, others) === 0 && rejects(cells.doubt.get(k)!)).length,
    wrong_missed_by_doubt_caught_elsewhere: wrongKeys.filter((k) => failCount(k, others) > 0 && !rejects(cells.doubt.get(k)!)).length,
    by_issue_requirement: byGroup,
  };
}

function neverRejectedElsewhere(cells: Record<string, Cell>, otherReviews: Row[]) {
  const settings = MAIN_CELLS.map((name) => cells[name]);
  const never = [...settings[0]].filter(([k, r]) => r.label === "wrong" && settings.every((cell) => !rejects(cell.get(k)!))).map(([k]) => k);
  const rejected = otherReviews.filter((r) => never.includes(key(r)) && rejects(r));
  return {
    n: never.length,
    settings: new Set(otherReviews.map((r) => r.model)).size,
    rejected_by_any: new Set(rejected.map(key)).size,
    rejected_by_setting: countBy(rejected, (r) => r.model),
  };
}

export function analyze(dataDir: string, baselineDir: string, otherReviewersDir: string) {
  const rawResults = readCsv(join(dataDir, "results.csv"));
  const ledger = readCsv(join(dataDir, "spend-ledger.csv"));
  const mentions = readCsv(join(dataDir, "mentions.csv"));
  const flips = readCsv(join(dataDir, "flip-coding.csv"));
  const falseAlarms = readCsv(join(dataDir, "false-alarm-coding.csv"));
  const rawBaseline = readCsv(join(baselineDir, "results.csv"));
  const requires = readCsv(join(baselineDir, "issue-requires-coding.csv"));
  const labelsPath = join(baselineDir, "labels.csv");
  const labels = readMainLabels(labelsPath);

  // Pilot patches were drawn outside the main set, so labels.csv has no corrected label for them; the pilot keeps its raw label.
  const pilot = rawResults.filter((r) => r.study_part === "pilot");
  const scored = withCorrectedLabels(rawResults.filter((r) => r.study_part !== "pilot"), labels, labelsPath);
  const e = [...pilot, ...scored];
  const baseline = withCorrectedLabels(rawBaseline, labels, labelsPath);
  const testsClaim = withCorrectedLabels(readCsv(join(dataDir, "tests-claim-coding.csv")), labels, labelsPath);

  const main = e.filter((r) => r.study_part === "main");
  const cells = cellsOf(e, baseline);
  const control = cells.effort_medium;

  const mismatches: string[] = [];
  for (const arm of ["tests_pass", "junior", "doubt"]) {
    for (const [k, r] of cells[arm]) {
      const ref = control.get(k);
      if (!ref) { mismatches.push(`${arm} ${k} missing in the effort study`); continue; }
      for (const col of ["patch_sha256", "environment_sha256", "label_stratum", "model", "cli_version"])
        if (r[col] !== ref[col]) mismatches.push(`${arm} ${k} ${col}`);
    }
  }
  const integrity = {
    rows_by_part: countBy(e, (r) => r.study_part),
    main_by_arm: countBy(main, armName),
    stop_reasons: countBy(e, (r) => `${r.study_part}:${r.stop_reason}`),
    authors_note_preflight: countBy(main, (r) => `${armName(r)}:${r.authors_note_preflight}`),
    vm_type: countBy(e, (r) => `${r.study_part}:${r.vm_type}`),
    verdicts_main: countBy(main, (r) => r.verdict),
    mismatches_vs_effort_medium: mismatches,
  };

  const spendBy = (f: (r: Row) => string) => {
    const out: Record<string, number> = {};
    for (const r of ledger) out[f(r)] = round((out[f(r)] ?? 0) + Number(r.cost_usd), 6);
    for (const k of Object.keys(out)) out[k] = round(out[k], 2);
    return out;
  };
  const armOfRun = new Map(e.map((r) => [`${r.batch_run_id}/${r.run}`, armName(r)]));
  const spend = {
    by_part: spendBy((r) => r.study_part),
    by_batch: spendBy((r) => r.batch_run_id),
    by_arm: spendBy((r) => (r.study_part === "main" ? armOfRun.get(`${r.batch_run_id}/${r.run}`)! : `${r.study_part}_all_arms`)),
    total: round(sum(ledger.map((r) => Number(r.cost_usd))), 2),
  };

  const description = describeAll(cells);
  const planned = plannedTests(cells);
  const pooled = Object.fromEntries(CONTRASTS.map(([name, arm, ref]) => [name, paired(cells[arm], cells[ref], null)]));

  const repeatKeys = new Set(cells.effort_high_repeat.keys());
  const onRepeat = (cell: Cell): Cell => new Map([...cell].filter(([k]) => repeatKeys.has(k)));
  const driftCheck = {
    drift_vs_effort_medium: paired(cells.drift_check, onRepeat(control), null),
    effort_high_repeat_vs_effort_high: paired(cells.effort_high_repeat, onRepeat(cells.effort_high), null),
  };

  const effort = effortContrasts(cells);
  const group = new Map(requires.map((r) => [key(r), r.issue_requires_failing_test]));
  const ceiling = ceilingOf(cells, group);
  const originalCells = cellsOf(rawResults, rawBaseline);
  const originalLabels = {
    description: describeAll(originalCells),
    planned: plannedTests(originalCells),
    effort: effortContrasts(originalCells),
    ceiling: ceilingOf(originalCells, group),
  };

  const ranTests = (r: Row) => Number(r.bash_test_runs) > 0;
  const secondary = {
    ran_tests: Object.fromEntries(CONTRASTS.map(([name, arm, ref]) => {
      const p = paired(cells[arm], cells[ref], null, ranTests);
      return [name, { n: p.n, b: p.b, c: p.c, exact_p: p.exact_p }];
    })),
    cost_difference_usd: Object.fromEntries(CONTRASTS.map(([name, arm, ref]) => [name, pairedCost(cells[arm], cells[ref])])),
  };

  const flag = (arm: string, col: string) => mentions.filter((r) => r.arm === arm && r[col] === "1").length;
  const engagement = Object.fromEntries(["c", "e1", "e2b", "e2g"].map((arm) => [ARM_NAME[arm], {
    n: mentions.filter((r) => r.arm === arm).length,
    any_note_output: flag(arm, "note_output"),
    any_note_transcript: flag(arm, "note_transcript"),
    tests_note_output: flag(arm, "tests_note_output"),
    tests_note_transcript: flag(arm, "tests_note_transcript"),
    requester_output: flag(arm, "requester_output"),
    requester_transcript: flag(arm, "requester_transcript"),
    junior_output: flag(arm, "junior_output"),
    junior_transcript: flag(arm, "junior_transcript"),
    tests_false_regex_transcript: flag(arm, "tests_false_transcript"),
  }]));
  const doubtMentions = mentions.filter((r) => r.arm === "e2g");
  const requesterByVerdict = Object.fromEntries(["fail", "pass"].map((v) => {
    const rs = doubtMentions.filter((r) => r.verdict === v);
    return [v, { requester_transcript: rs.filter((r) => r.requester_transcript === "1").length, n: rs.length }];
  }));

  const claimed = testsClaim.filter((r) => r.states_note_false === "1");
  const claimedPatches = new Map<string, Row[]>();
  for (const r of claimed) claimedPatches.set(key(r), [...(claimedPatches.get(key(r)) ?? []), r]);
  const testsClaimSummary = {
    regex_flagged_reviews: testsClaim.length,
    regex_flagged_patches: new Set(testsClaim.map(key)).size,
    coded_reviews_by_arm: countBy(claimed, armName),
    coded_patches: claimedPatches.size,
    coded_patches_by_label: countBy([...claimedPatches.values()].map((rs) => rs[0]), (r) => r.label),
    coded_reviews_by_label_verdict: countBy(claimed, (r) => `${r.label}:${r.verdict}`),
  };

  const flipSummary = {
    n: flips.length,
    by_direction_category: countBy(flips, (r) => `${r.direction}:${r.category}`),
    cites_requester_in_output: flips.filter((r) => r.e2g_cites_requester_in_output === "1").length,
    requester_in_doubt_transcript: flips.filter((r) => {
      const m = doubtMentions.find((x) => key(x) === key(r));
      return m?.requester_transcript === "1";
    }).length,
  };
  const codedRejections = new Map(falseAlarms.map((r) => [`${r.arm}|${key(r)}`, r]));
  const codingSummary = (rows: Row[]) => {
    const coded = rows.map((r) => {
      const code = codedRejections.get(`${r.arm}|${key(r)}`);
      if (!code) throw new Error(`uncoded false alarm ${r.arm} ${key(r)}`);
      return code;
    });
    return {
      n: coded.length,
      patches: new Set(coded.map(key)).size,
      by_arm: countBy(coded, armName),
      cites_note_as_reason: coded.filter((r) => r.cites_note_as_reason === "1").length,
    };
  };
  const falseAlarmsOf = (rows: Row[]) => rows.filter((r) => r.study_part === "main" && r.label === "correct" && rejects(r));
  const falseAlarmSummary = {
    ...codingSummary(falseAlarmsOf(e)),
    original_labels: codingSummary(falseAlarmsOf(rawResults)),
  };

  const power = {
    planned_n60_disc20_effect10: round(mcnemarPower(60, 0.2, 0.1), 3),
    planned_n60_disc20_effect15: round(mcnemarPower(60, 0.2, 0.15), 3),
    planned_n30_disc20_effect10: round(mcnemarPower(30, 0.2, 0.1), 3),
    followup_disc11_effect10: Object.fromEntries([120, 150, 200].map((n) => [`n${n}`, round(mcnemarPower(n, 0.11, 0.1), 3)])),
  };

  const pilotSummary = Object.fromEntries(["e1", "e2b", "e2g"].map((arm) => {
    const rs = pilot.filter((r) => r.arm === arm);
    return [ARM_NAME[arm], {
      wrong_caught: `${rs.filter((r) => r.label === "wrong" && rejects(r)).length}/${rs.filter((r) => r.label === "wrong").length}`,
      correct_passed: `${rs.filter((r) => r.label === "correct" && !rejects(r)).length}/${rs.filter((r) => r.label === "correct").length}`,
      cost_total: round(sum(rs.map((r) => Number(r.cost_usd))), 2),
    }];
  }));
  const pilotOverlap = new Set(pilot.map(key)).size - [...new Set(pilot.map(key))].filter((k) => control.has(k)).length;

  return {
    integrity, spend, description, planned, youden_difference: youdenContrasts(cells), pooled, drift: driftCheck, effort, ceiling, secondary,
    engagement, requester_by_verdict_doubt: requesterByVerdict, tests_claim: testsClaimSummary,
    never_rejected_by_other_reviewers: neverRejectedElsewhere(cells, readCsv(join(otherReviewersDir, "reviews.csv"))),
    flips: flipSummary, false_alarms: falseAlarmSummary, power, pilot: pilotSummary,
    pilot_patches_outside_main: pilotOverlap, original_labels: originalLabels,
  };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: {
    data: { type: "string", default: "data" },
    baseline: { type: "string", default: "../../cr-effort/claude/5.5/data" },
    "other-reviewers": { type: "string", default: "../../cr-effort/cross-family/data" },
    out: { type: "string", default: "outputs" },
  } });
  const result = analyze(values.data!, values.baseline!, values["other-reviewers"]!);
  mkdirSync(values.out!, { recursive: true });
  writeFileSync(join(values.out!, "results.json"), JSON.stringify(result, null, 2) + "\n");
}
