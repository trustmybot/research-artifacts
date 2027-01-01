import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { parseCsv, patchId, type Row } from "../../../../harness/analysis/data.ts";
import {
  bcaMean, mcnemarOneSided, mcnemarTwoSided, median, mulberry32, newcombePaired, normalQuantile, percentileBootstrap, phi,
  stratifiedPairedYoudenDiff, tangoCi, wilson, youdenCi, Z975, type Interval, type PairedTable,
} from "../../../../harness/analysis/stats.ts";

const LABEL_SET = "main";
const RESAMPLES = 10_000;
const SEED = 20261106;
const RUNGS = ["read_only", "tests", "tests_spec"] as const;
const MODELS = ["opus", "sonnet", "haiku"] as const;
const RUNG_PAIRS = [["read_only", "tests"], ["tests", "tests_spec"], ["read_only", "tests_spec"]] as const;
const BEHAVIOUR_COLUMNS = ["tool_calls", "turns", "thinking_tokens", "bash_test_runs", "suite_runs", "test_writes"] as const;
const MEMORY_FIELDS = ["memory_cited", "memory_proven", "memory_in_thinking_decisive", "memory_in_final_reasons", "memory_sole_basis", "evidence_supports_verdict", "guess"] as const;
const DEFAULT_MEMORY = join(import.meta.dirname, "..", "..", "..", "cr-effort", "claude", "5.5", "data", "memory-coding.csv");

type Rung = (typeof RUNGS)[number];
type Model = (typeof MODELS)[number];
type Label = "wrong" | "correct";
type Scheme = { name: string; label_column: "label" | "original_label"; malformed_as: "reject" | "accept" };
export type Patch = { id: string; instance_id: string; agent_id: string; labels: Record<Scheme["label_column"], Label>; rows: Record<Model, Record<Rung, Row>> };

export const SCHEMES: Scheme[] = [
  { name: "primary", label_column: "label", malformed_as: "reject" },
  { name: "malformed_accept", label_column: "label", malformed_as: "accept" },
  { name: "original_labels", label_column: "original_label", malformed_as: "reject" },
];

const SHALLOW_SIGNALS: Record<string, (r: Row) => boolean> = {
  no_thinking: (r) => num(r, "thinking_tokens") === 0,
  at_most_one_tool_call: (r) => num(r, "tool_calls") <= 1,
  no_test_run: (r) => num(r, "bash_test_runs") === 0,
};

export const r4 = (x: number) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
const r6 = (x: number) => (Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : null);
export const interval = (ci: Interval, round = r4) => ({ estimate: round(ci.estimate), lower: round(ci.lower), upper: round(ci.upper) });
const expInterval = (ci: Interval) => ({ estimate: r4(Math.exp(ci.estimate)), lower: r4(Math.exp(ci.lower)), upper: r4(Math.exp(ci.upper)) });
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const mean = (xs: number[]) => sum(xs) / xs.length;
const geometricMean = (xs: number[]) => Math.exp(mean(xs.map(Math.log)));
const shortModel = (model: string) => model.replace(/^claude-/, "").replace(/-5-5$/, "");
const pairName = ([from, to]: readonly [Rung, Rung]) => `${from}_to_${to}`;

function num(r: Row, column: string): number {
  const x = Number(r[column]);
  if (r[column] === "" || !Number.isFinite(x)) throw new Error(`${r.run}: ${column} is "${r[column]}", expected a number`);
  return x;
}

function cost(r: Row): number {
  const x = num(r, "cost_usd");
  if (x <= 0) throw new Error(`${r.run}: cost_usd ${x} is not positive, so it has no log`);
  return x;
}

const pickQuantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))];

// BCa for any statistic of resampled items, with jackknife acceleration. It draws resamples in the same order as
// stats.ts bcaMean, so on the mean of numbers it reproduces bcaMean.
export function bca<T>(items: T[], statistic: (sample: T[]) => number, resamples: number, seed: number, z = Z975): Interval & { z0: number; acceleration: number } {
  const n = items.length;
  const theta = statistic(items);
  const random = mulberry32(seed);
  const boot: number[] = [];
  for (let r = 0; r < resamples; r++) {
    const sample = new Array<T>(n);
    for (let i = 0; i < n; i++) sample[i] = items[Math.floor(random() * n)];
    boot.push(statistic(sample));
  }
  boot.sort((x, y) => x - y);
  const below = boot.filter((b) => b < theta).length + 0.5 * boot.filter((b) => b === theta).length;
  const z0 = normalQuantile(below / resamples);
  const jack = items.map((_, i) => statistic(items.filter((__, j) => j !== i)));
  const jm = mean(jack);
  const num3 = sum(jack.map((j) => (jm - j) ** 3));
  const den = 6 * Math.pow(sum(jack.map((j) => (jm - j) ** 2)), 1.5);
  const acceleration = den === 0 ? 0 : num3 / den;
  const adjusted = (zAlpha: number) => phi(z0 + (z0 + zAlpha) / (1 - acceleration * (z0 + zAlpha)));
  return { estimate: theta, lower: pickQuantile(boot, adjusted(-z)), upper: pickQuantile(boot, adjusted(z)), z0, acceleration };
}

export function loadPatches(dataDir: string): Patch[] {
  const read = (file: string) => parseCsv(readFileSync(join(dataDir, file), "utf8"), file);
  const patches = new Map<string, Patch>();
  for (const l of read("labels.csv").filter((r) => r.set === LABEL_SET)) {
    if (patches.has(l.patch_sha256)) throw new Error(`labels.csv: duplicate ${LABEL_SET} label for patch ${l.patch_sha256}`);
    for (const column of ["label", "original_label"] as const) {
      if (l[column] !== "wrong" && l[column] !== "correct") throw new Error(`labels.csv: ${patchId(l)} has ${column} "${l[column]}"`);
    }
    patches.set(l.patch_sha256, {
      id: patchId(l), instance_id: l.instance_id, agent_id: l.agent_id,
      labels: { label: l.label as Label, original_label: l.original_label as Label },
      rows: Object.fromEntries(MODELS.map((m) => [m, {}])) as Patch["rows"],
    });
  }
  for (const r of [...read("results.csv"), ...read("baseline.csv")]) {
    const model = shortModel(r.model) as Model;
    const rung = r.rung as Rung;
    if (!MODELS.includes(model) || !RUNGS.includes(rung)) throw new Error(`${r.run}: unexpected model ${r.model} or rung ${r.rung}`);
    const patch = patches.get(r.patch_sha256);
    if (!patch) throw new Error(`${r.run}: patch ${r.patch_sha256} has no ${LABEL_SET} label`);
    if (patch.rows[model][rung]) throw new Error(`${r.run}: second review of ${patch.id} for ${model} ${rung}`);
    patch.rows[model][rung] = r;
  }
  for (const p of patches.values()) for (const m of MODELS) for (const rung of RUNGS) {
    if (!p.rows[m][rung]) throw new Error(`${p.id}: no ${m} review on ${rung}`);
  }
  return [...patches.values()];
}

export const rejects = (r: Row, scheme: Scheme) => (r.verdict === "pass" ? false : r.verdict === "fail" ? true : scheme.malformed_as === "reject");
const labelOf = (p: Patch, scheme: Scheme) => p.labels[scheme.label_column];

// Paired table of the reject flag, first condition against second: a both reject, b only the first, c only the second.
export function pairedRejects(patches: Patch[], first: (p: Patch) => Row, second: (p: Patch) => Row, scheme: Scheme): PairedTable {
  const t = { a: 0, b: 0, c: 0, d: 0 };
  for (const p of patches) {
    const x = rejects(first(p), scheme), y = rejects(second(p), scheme);
    if (x && y) t.a++; else if (x) t.b++; else if (y) t.c++; else t.d++;
  }
  return t;
}

function youden(patches: Patch[], model: Model, rung: Rung, scheme: Scheme) {
  const wrong = patches.filter((p) => labelOf(p, scheme) === "wrong");
  const correct = patches.filter((p) => labelOf(p, scheme) === "correct");
  const caught = wrong.filter((p) => rejects(p.rows[model][rung], scheme)).length;
  const falseAlarms = correct.filter((p) => rejects(p.rows[model][rung], scheme)).length;
  return { wrong: wrong.length, correct: correct.length, caught, falseAlarms, j: caught / wrong.length - falseAlarms / correct.length };
}

function transitions(patches: Patch[], scheme: Scheme) {
  const pattern = (p: Patch, m: Model) => RUNGS.map((rung) => (rejects(p.rows[m][rung], scheme) ? "reject" : "accept")).join("/");
  const allPatterns = ["accept", "reject"].flatMap((a) => ["accept", "reject"].flatMap((b) => ["accept", "reject"].map((c) => `${a}/${b}/${c}`)));
  const byLabel = (list: Patch[], m: Model) => Object.fromEntries(allPatterns.map((k) => [k, list.filter((p) => pattern(p, m) === k).length]));
  return {
    pattern_order: RUNGS.join("/"),
    by_model: Object.fromEntries(MODELS.map((m) => {
      const wrong = patches.filter((p) => labelOf(p, scheme) === "wrong");
      const correct = patches.filter((p) => labelOf(p, scheme) === "correct");
      const caughtNotReadOnly = (rung: Rung) => wrong.filter((p) => rejects(p.rows[m][rung], scheme) && !rejects(p.rows[m].read_only, scheme)).map((p) => p.id);
      return [m, {
        patterns: { wrong: byLabel(wrong, m), correct: byLabel(correct, m) },
        pairs: Object.fromEntries(RUNG_PAIRS.map(([from, to]) => [pairName([from, to]), {
          table: "reject flag: a both, b only " + from + ", c only " + to + ", d neither",
          wrong: pairedRejects(wrong, (p) => p.rows[m][from], (p) => p.rows[m][to], scheme),
          correct: pairedRejects(correct, (p) => p.rows[m][from], (p) => p.rows[m][to], scheme),
        }])),
        wrong_caught_missed_by_read_only: { tests: caughtNotReadOnly("tests"), tests_spec: caughtNotReadOnly("tests_spec") },
      }];
    })),
  };
}

export function ladder(patches: Patch[], scheme: Scheme) {
  const wrong = patches.filter((p) => labelOf(p, scheme) === "wrong");
  const correct = patches.filter((p) => labelOf(p, scheme) === "correct");
  return Object.fromEntries(MODELS.map((m) => [m, {
    rungs: Object.fromEntries(RUNGS.map((rung) => {
      const y = youden(patches, m, rung, scheme);
      const j = youdenCi(y.caught, y.wrong, y.falseAlarms, y.correct);
      return [rung, {
        wrong: y.wrong, correct: y.correct, caught: y.caught, missed: y.wrong - y.caught, false_alarms: y.falseAlarms,
        malformed: patches.filter((p) => !["pass", "fail"].includes(p.rows[m][rung].verdict)).length,
        catch: interval(wilson(y.caught, y.wrong)),
        miss: interval(wilson(y.wrong - y.caught, y.wrong)),
        false_alarm: interval(wilson(y.falseAlarms, y.correct)),
        balanced_agreement: interval({ estimate: (1 + j.estimate) / 2, lower: (1 + j.lower) / 2, upper: (1 + j.upper) / 2 }),
        j: interval(j),
      }];
    })),
    pairs: Object.fromEntries(RUNG_PAIRS.map(([from, to]) => {
      const w = pairedRejects(wrong, (p) => p.rows[m][to], (p) => p.rows[m][from], scheme);
      const c = pairedRejects(correct, (p) => p.rows[m][to], (p) => p.rows[m][from], scheme);
      return [pairName([from, to]), {
        difference: `${to} minus ${from}`,
        catch: interval(newcombePaired(w.a, w.b, w.c, w.d)),
        false_alarm: interval(newcombePaired(c.a, c.b, c.c, c.d)),
        delta_j: interval(stratifiedPairedYoudenDiff(w, c)),
      }];
    })),
  }]));
}

function crossModel(patches: Patch[], scheme: Scheme) {
  const wrong = patches.filter((p) => labelOf(p, scheme) === "wrong");
  const correct = patches.filter((p) => labelOf(p, scheme) === "correct");
  const haikuVsOpus = Object.fromEntries(RUNGS.map((rung) => {
    const w = pairedRejects(wrong, (p) => p.rows.haiku[rung], (p) => p.rows.opus[rung], scheme);
    const c = pairedRejects(correct, (p) => p.rows.haiku[rung], (p) => p.rows.opus[rung], scheme);
    const oneSided = mcnemarOneSided(w.c, w.b);
    const twoSided = mcnemarTwoSided(w.b, w.c);
    return [rung, {
      difference: "haiku minus opus",
      wrong_table: w, correct_table: c,
      mcnemar_wrong: {
        haiku_only_catches: w.b, opus_only_catches: w.c,
        two_sided: { exact_p: r4(twoSided.exact_p), mid_p: r4(twoSided.mid_p) },
        one_sided_opus_catches_more: { exact_p: r4(oneSided.exact_p), mid_p: r4(oneSided.mid_p) },
      },
      false_success_tango: interval(tangoCi(w.c, w.b, wrong.length)),
      false_alarm_tango: interval(tangoCi(c.b, c.c, correct.length)),
      delta_j: interval(stratifiedPairedYoudenDiff(w, c)),
      cost_ratio_geometric: expInterval(bcaMean(patches.map((p) => Math.log(cost(p.rows.haiku[rung]) / cost(p.rows.opus[rung]))), RESAMPLES, SEED)),
    }];
  }));
  const jOf = (sample: Patch[], m: Model, rung: Rung) => {
    let w = 0, caught = 0, c = 0, alarms = 0;
    for (const p of sample) {
      const reject = rejects(p.rows[m][rung], scheme);
      if (labelOf(p, scheme) === "wrong") { w++; if (reject) caught++; } else { c++; if (reject) alarms++; }
    }
    return caught / w - alarms / c;
  };
  const deltaJDifference = Object.fromEntries(RUNG_PAIRS.map(([from, to]) => {
    const statistic = (sample: Patch[]) => (jOf(sample, "haiku", to) - jOf(sample, "haiku", from)) - (jOf(sample, "opus", to) - jOf(sample, "opus", from));
    return [pairName([from, to]), {
      difference: `haiku ΔJ(${to} minus ${from}) minus opus ΔJ(${to} minus ${from})`,
      interval: "percentile bootstrap over patches",
      ...interval(percentileBootstrap(patches, statistic, RESAMPLES, SEED)),
    }];
  }));
  return { haiku_vs_opus: haikuVsOpus, delta_j_difference: deltaJDifference };
}

function costPerCaught(patches: Patch[], scheme: Scheme) {
  return Object.fromEntries(MODELS.map((m) => [m, Object.fromEntries(RUNGS.map((rung) => {
    const statistic = (sample: Patch[]) => sum(sample.map((p) => cost(p.rows[m][rung]))) / sample.filter((p) => labelOf(p, scheme) === "wrong" && rejects(p.rows[m][rung], scheme)).length;
    return [rung, interval(bca(patches, statistic, RESAMPLES, SEED), r6)];
  }))]));
}

function costBlock(patches: Patch[], scheme: Scheme) {
  const perCaught = costPerCaught(patches, scheme);
  return {
    unit: "USD",
    cost_per_caught: "total cost of the rung's reviews divided by the wrong patches it caught, BCa over patches",
    by_model: Object.fromEntries(MODELS.map((m) => [m, {
      rungs: Object.fromEntries(RUNGS.map((rung) => {
        const c = patches.map((p) => cost(p.rows[m][rung]));
        return [rung, { reviews: c.length, mean: r6(mean(c)), median: r6(median(c)), geometric_mean: r6(geometricMean(c)), total: r6(sum(c)), per_caught_wrong: perCaught[m][rung] }];
      })),
      ratios: Object.fromEntries(RUNG_PAIRS.map(([from, to]) => [pairName([from, to]), {
        ratio: `geometric mean of ${to} over ${from}, BCa on per-patch log ratios`,
        ...expInterval(bcaMean(patches.map((p) => Math.log(cost(p.rows[m][to]) / cost(p.rows[m][from]))), RESAMPLES, SEED)),
      }])),
    }])),
  };
}

function behaviour(patches: Patch[]) {
  const scheme = SCHEMES[0];
  return {
    shallow_signals: { no_thinking: "thinking_tokens == 0", at_most_one_tool_call: "tool_calls <= 1", no_test_run: "bash_test_runs == 0" },
    by_model: Object.fromEntries(MODELS.map((m) => {
      const testRunDiffs = patches.map((p) => num(p.rows[m].tests, "bash_test_runs") - num(p.rows[m].tests_spec, "bash_test_runs"));
      return [m, {
        rungs: Object.fromEntries(RUNGS.map((rung) => {
          const rows = patches.map((p) => p.rows[m][rung]);
          const passes = patches.filter((p) => p.rows[m][rung].verdict === "pass");
          const wrongPasses = passes.filter((p) => labelOf(p, scheme) === "wrong");
          return [rung, {
            metrics: Object.fromEntries(BEHAVIOUR_COLUMNS.map((col) => {
              const xs = rows.map((r) => num(r, col));
              return [col, { mean: r4(mean(xs)), median: r4(median(xs)) }];
            })),
            shallow_pass: {
              passes: passes.length,
              wrong_passes: wrongPasses.length,
              signals: Object.fromEntries(Object.entries(SHALLOW_SIGNALS).map(([name, hit]) => [name, {
                passes: passes.filter((p) => hit(p.rows[m][rung])).length,
                wrong_passes: wrongPasses.filter((p) => hit(p.rows[m][rung])).length,
              }])),
            },
          }];
        })),
        shell_test_runs_tests_vs_tests_spec: {
          tests_mean: r4(mean(patches.map((p) => num(p.rows[m].tests, "bash_test_runs")))),
          tests_spec_mean: r4(mean(patches.map((p) => num(p.rows[m].tests_spec, "bash_test_runs")))),
          mean_difference: { difference: "tests minus tests_spec, paired by patch, BCa", ...interval(bcaMean(testRunDiffs, RESAMPLES, SEED)) },
        },
      }];
    })),
  };
}

function issueRequirement(patches: Patch[], coding: Map<string, string>, scheme: Scheme) {
  const wrong = patches.filter((p) => labelOf(p, scheme) === "wrong");
  const groupOf = (p: Patch) => coding.get(p.id) ?? "uncoded";
  const groups = [...new Set(wrong.map(groupOf))].sort();
  const misses = (p: Patch, m: Model, rung: Rung) => !rejects(p.rows[m][rung], scheme);
  return {
    column: "issue_requires_failing_test",
    by_model: Object.fromEntries(MODELS.map((m) => [m, Object.fromEntries(groups.map((g) => {
      const members = wrong.filter((p) => groupOf(p) === g);
      const x12 = members.filter((p) => misses(p, m, "tests") && !misses(p, m, "tests_spec")).length;
      const x21 = members.filter((p) => !misses(p, m, "tests") && misses(p, m, "tests_spec")).length;
      return [g, {
        wrong: members.length,
        miss: Object.fromEntries(RUNGS.map((rung) => [rung, { k: members.filter((p) => misses(p, m, rung)).length, ...interval(wilson(members.filter((p) => misses(p, m, rung)).length, members.length)) }])),
        tests_minus_tests_spec_miss: { tests_only_misses: x12, tests_spec_only_misses: x21, ...interval(tangoCi(x12, x21, members.length)) },
      }];
    }))])),
  };
}

function memory(patches: Patch[], codingRows: Row[]) {
  const byRun = new Map<string, Row[]>();
  for (const r of codingRows) byRun.set(`${r.run_id}|${r.run}`, [...(byRun.get(`${r.run_id}|${r.run}`) ?? []), r]);
  const codingFor = (r: Row) => byRun.get(`${r.origin_run_id}|${r.run}`) ?? byRun.get(`${r.batch_run_id}|${r.run}`);
  const matched = patches.flatMap((p) => {
    const coded = codingFor(p.rows.opus.tests_spec);
    return coded ? [{ label: p.labels.label, coded }] : [];
  });
  const isTrue = (coded: Row[], field: string) => coded.some((r) => r[field] === "true");
  const countOf = (field: string, label?: Label) => matched.filter((x) => (!label || x.label === label) && isTrue(x.coded, field)).length;
  return {
    source: "cr-effort memory-coding.csv, joined to the Opus tests_spec reviews by origin_run_id (else batch_run_id) and run",
    double_coded_rule: "a field is true when either coder marked it true",
    opus_tests_spec_reviews: patches.length,
    double_coded: matched.filter((x) => x.coded.length > 1).length,
    n: { all: matched.length, wrong: matched.filter((x) => x.label === "wrong").length, correct: matched.filter((x) => x.label === "correct").length },
    fields: Object.fromEntries(MEMORY_FIELDS.map((f) => [f, { all: countOf(f), wrong: countOf(f, "wrong"), correct: countOf(f, "correct") }])),
  };
}

const NOT_DONE = [
  {
    analysis: "memory coding of the upstream fix on read_only and tests, and on the Sonnet and Haiku tests_spec cells",
    filed_in: "osf/cr-tests-claude-5.5/filing.md (Exploratory analysis)",
    reason: "no coding exists for these reviews; they were not coded. The Opus tests_spec reviews are reported under memory from cr-effort's coding",
  },
  {
    analysis: "files read per review",
    filed_in: "osf/cr-repo-claude-5.5/filing.md (Exploratory, tool calls and files read)",
    reason: "results.csv has no files-read column; counting it needs transcript-level parsing beyond results.csv",
  },
  {
    analysis: "Tango CI on the Haiku minus Opus difference in J",
    filed_in: "osf/cr-tests-claude-5.5/filing.md (Exploratory, paired McNemar and Tango CI on false success, false alarm and J)",
    reason: "J is a difference of two proportions on different patch strata, which the Tango score interval does not cover; cross_model reports its paired difference with Newcombe intervals per stratum combined by MOVER instead",
  },
];

export function explore(dataDir: string, memoryPath: string) {
  const patches = loadPatches(dataDir);
  const coding = new Map(parseCsv(readFileSync(join(dataDir, "issue-requires-coding.csv"), "utf8"), "issue-requires-coding.csv").map((r) => [patchId(r), r.issue_requires_failing_test]));
  const memoryRows = parseCsv(readFileSync(memoryPath, "utf8"), memoryPath);
  const schemeBlocks = (scheme: Scheme) => ({
    transitions: transitions(patches, scheme),
    ladder: ladder(patches, scheme),
    cross_model: crossModel(patches, scheme),
    cost_per_caught_wrong: costPerCaught(patches, scheme),
    issue_requirement: issueRequirement(patches, coding, scheme),
  });
  const [primary, ...sensitivity] = SCHEMES;
  const main = schemeBlocks(primary);
  return {
    method: {
      label_set: LABEL_SET,
      primary: { labels: primary.label_column, malformed_as: primary.malformed_as },
      sensitivity: Object.fromEntries(sensitivity.map((s) => [s.name, { labels: s.label_column, malformed_as: s.malformed_as }])),
      models: {
        opus: { effort: "medium", filed: true },
        sonnet: { effort: "high", filed: false, note: "descriptive only; no filing covers Sonnet" },
        haiku: { effort: "high", filed: true },
      },
      rungs: RUNGS,
      bootstrap: { resamples: RESAMPLES, seed: SEED, generator: "mulberry32", unit: "patch" },
      confidence: 0.95,
      exploratory: "no confirmatory claim",
    },
    transitions: main.transitions,
    ladder: main.ladder,
    cross_model: main.cross_model,
    cost: costBlock(patches, primary),
    behaviour: behaviour(patches),
    issue_requirement: main.issue_requirement,
    memory: memory(patches, memoryRows),
    not_done: NOT_DONE,
    sensitivity: Object.fromEntries(sensitivity.map((s) => [s.name, schemeBlocks(s)])),
  };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { data: { type: "string" }, out: { type: "string" }, memory: { type: "string" } } });
  if (!values.data || !values.out) {
    console.error("usage: node explore.ts --data <data dir> --out <explore.json> [--memory <cr-effort memory-coding.csv>]");
    process.exit(2);
  }
  const report = explore(values.data, values.memory ?? DEFAULT_MEMORY);
  mkdirSync(dirname(values.out), { recursive: true });
  writeFileSync(values.out, JSON.stringify(report, null, 2) + "\n");
}
