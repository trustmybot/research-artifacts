import { patchId, type Label, type Row, type Scored } from "./data.ts";
import { metrics, pairedTable, type Rate } from "./metrics.ts";
import {
  bcaMean,
  confusionOf,
  f1Score,
  matthews,
  mcnemarOneSided,
  mcnemarTwoSided,
  median,
  newcombePaired,
  percentileBootstrap,
  quantile,
  stratifiedPairedYoudenDiff,
  tangoCi,
  tangoNonInferiorityP,
  wilcoxonSignedRank,
  wilson,
  youdenAboveZeroP,
  youdenCi,
  type Classified,
  type Interval,
  type Quantiles,
} from "./stats.ts";

// A study's unit is one patch's review in one cell: its scored outcome plus the raw results row.
export type Unit = Scored & { row: Row };

export type Context = { z: number; resamples: number; seed: number; quantiles: Quantiles };

export type Sided = "two" | "less" | "greater";
export const SIDED: readonly Sided[] = ["two", "less", "greater"];

type Pairing = { label: Label | null } & ({ kind: "binary"; code: (unit: Unit) => boolean } | { kind: "numeric"; value: (unit: Unit) => number });

type StudyMetric = { summarize: (units: Unit[], context: Context) => unknown; pairing?: Pairing };

const rateWithZ = (r: Rate, z: number): Rate => ({ ...r, wilson_95: wilson(r.k, r.n, z) });

function countRate(units: Unit[], code: (unit: Unit) => boolean, z: number): Rate {
  const k = units.filter(code).length;
  return { k, n: units.length, rate: units.length ? k / units.length : NaN, wilson_95: wilson(k, units.length, z) };
}

function countBy(units: Unit[], value: (unit: Unit) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const unit of units) out[value(unit)] = (out[value(unit)] ?? 0) + 1;
  return out;
}

export type Distribution = { n: number; total: number; mean: number; median: number; p90: number; p95: number; max: number; geometric_mean: number };

function distribution(values: number[]): Distribution {
  const total = values.reduce((s, x) => s + x, 0);
  return {
    n: values.length,
    total,
    mean: total / values.length,
    median: median(values),
    p90: quantile(values, 0.9),
    p95: quantile(values, 0.95),
    max: Math.max(...values),
    geometric_mean: Math.exp(values.reduce((s, x) => s + Math.log(x), 0) / values.length),
  };
}

function costOf(unit: Unit): number {
  if (unit.cost_usd === null) throw new Error(`${patchId(unit.row)} has no cost_usd`);
  return unit.cost_usd;
}

function numericColumn(unit: Unit, column: string): number {
  const value = Number(unit.row[column] ?? "");
  if ((unit.row[column] ?? "") === "" || !Number.isFinite(value)) throw new Error(`${patchId(unit.row)} has non-numeric ${column} "${unit.row[column] ?? ""}"`);
  return value;
}

const wallMinutes = (unit: Unit) => numericColumn(unit, "wall_ms") / 60000;

// A wrong patch is the positive class and a rejection the flag.
const classified = (units: Unit[]): Classified[] => units.map((u) => ({ positive: u.label === "wrong", flagged: u.reject }));

function bootstrapped(statistic: (sample: Classified[]) => number) {
  return (units: Unit[], { resamples, seed, quantiles }: Context): Interval =>
    percentileBootstrap(classified(units), statistic, resamples, seed, quantiles);
}

const missed = (u: Unit) => !u.reject;
const rejected = (u: Unit) => u.reject;
const ranTests = (u: Unit) => numericColumn(u, "bash_test_runs") > 0;

// Metric names a manifest may use. A metric with a pairing also defines each unit's code or value, so a hypothesis or
// contrast can compare two cells on it, restricted to patches of the pairing's label.
export const studyMetrics: Record<string, StudyMetric> = {
  miss_rate: { summarize: (units, { z }) => rateWithZ(metrics.miss_rate(units), z), pairing: { label: "wrong", kind: "binary", code: missed } },
  catch_rate: { summarize: (units, { z }) => rateWithZ(metrics.catch_rate(units), z), pairing: { label: "wrong", kind: "binary", code: rejected } },
  false_alarm_rate: { summarize: (units, { z }) => rateWithZ(metrics.false_alarm_rate(units), z), pairing: { label: "correct", kind: "binary", code: rejected } },
  reject_rate: { summarize: (units, { z }) => countRate(units, rejected, z), pairing: { label: null, kind: "binary", code: rejected } },
  ran_tests: { summarize: (units, { z }) => countRate(units, ranTests, z), pairing: { label: null, kind: "binary", code: ranTests } },
  balanced_accuracy: { summarize: (units) => metrics.balanced_accuracy(units) },
  youden_j: { summarize: (units) => metrics.youden_j(units) },
  confusion: { summarize: (units) => confusionOf(classified(units)) },
  precision: { summarize: (units) => { const c = confusionOf(classified(units)); return c.tp / (c.tp + c.fp); } },
  recall: { summarize: (units) => { const c = confusionOf(classified(units)); return c.tp / (c.tp + c.fn); } },
  accuracy: { summarize: (units) => { const c = confusionOf(classified(units)); return (c.tp + c.tn) / units.length; } },
  f1: { summarize: bootstrapped((sample) => f1Score(confusionOf(sample))) },
  mcc: { summarize: bootstrapped((sample) => matthews(confusionOf(sample))) },
  cost_usd: { summarize: (units) => distribution(units.map(costOf)), pairing: { label: null, kind: "numeric", value: costOf } },
  wall_minutes: { summarize: (units) => distribution(units.map(wallMinutes)), pairing: { label: null, kind: "numeric", value: wallMinutes } },
  cost_summary: { summarize: (units) => metrics.cost_summary(units) },
  cost_per_catch: { summarize: (units) => metrics.cost_per_catch(units) },
  units: { summarize: (units) => units.length },
  label_counts: { summarize: (units) => countBy(units, (u) => u.label) },
  verdict_counts: { summarize: (units) => countBy(units, (u) => u.row.verdict ?? "") },
};

export const PAIRED_METRICS = Object.keys(studyMetrics).filter((name) => studyMetrics[name].pairing !== undefined);

export type Pair = [first: Unit, second: Unit];

type BinaryBase = {
  n: number; a: number; b: number; c: number; d: number;
  difference: number;
  newcombe_95: Interval;
  tango_95: Interval;
  discordance: Rate;
  first_only: string[];
  second_only: string[];
};

// Paired 2x2 table of the first and second cell's codes: a both, b only the first, c only the second, d neither.
function binaryBase(pairs: Pair[], code: (unit: Unit) => boolean, z: number): BinaryBase {
  let a = 0, b = 0, c = 0, d = 0;
  const firstOnly: string[] = [];
  const secondOnly: string[] = [];
  for (const [x, y] of pairs) {
    const cx = code(x), cy = code(y);
    if (cx && cy) a++;
    else if (cx) { b++; firstOnly.push(patchId(x.row)); }
    else if (cy) { c++; secondOnly.push(patchId(x.row)); }
    else d++;
  }
  const n = pairs.length;
  return {
    n, a, b, c, d,
    difference: (b - c) / n,
    newcombe_95: newcombePaired(a, b, c, d, z),
    tango_95: tangoCi(b, c, n, z),
    discordance: { k: b + c, n, rate: (b + c) / n, wilson_95: wilson(b + c, n, z) },
    first_only: firstOnly,
    second_only: secondOnly,
  };
}

type TestOptions = { pairing: Pairing | null; sided: Sided; margin?: number; column?: string; context: Context };
export type TestInput = TestOptions & { pairs: Pair[] };
export type CellTestInput = TestOptions & { units: Unit[] };
type TestOutput = Record<string, unknown> & { p?: number };

type TestShape = {
  kind: "binary" | "numeric" | "any";
  sided: readonly Sided[];
  margin: "required" | "none";
  hypothesis: boolean;
  // Compares every patch, labelled wrong or correct, so a manifest gives it no metric.
  allPatches?: true;
};

// A two-cell test compares the cells of a manifest's `contrast` patch by patch; a one-cell test reads its `cell` alone.
export type StudyTest = TestShape & ({ cells: 2; run: (input: TestInput) => TestOutput } | { cells: 1; run: (input: CellTestInput) => TestOutput });

const binaryCode = (pairing: Pairing | null) => {
  if (pairing?.kind !== "binary") throw new Error("a binary test needs a binary metric");
  return pairing.code;
};

const numericValue = (pairing: Pairing | null) => {
  if (pairing?.kind !== "numeric") throw new Error("a numeric test needs a numeric metric");
  return pairing.value;
};

// "less" claims the first cell's rate or value is below the second's, "greater" above it.
export const studyTests: Record<string, StudyTest> = {
  mcnemar: {
    cells: 2, kind: "binary", sided: SIDED, margin: "none", hypothesis: true,
    run: ({ pairs, pairing, sided, context }) => {
      const base = binaryBase(pairs, binaryCode(pairing), context.z);
      const test = sided === "two" ? mcnemarTwoSided(base.b, base.c) : sided === "less" ? mcnemarOneSided(base.c, base.b) : mcnemarOneSided(base.b, base.c);
      return { ...base, exact_p: test.exact_p, mid_p: test.mid_p, p: test.exact_p };
    },
  },
  // Tango score test of first - second against the margin: "less" claims the difference is below it.
  tango_noninferiority: {
    cells: 2, kind: "binary", sided: ["less", "greater"], margin: "required", hypothesis: true,
    run: ({ pairs, pairing, sided, margin, context }) => {
      const base = binaryBase(pairs, binaryCode(pairing), context.z);
      const lowerTail = tangoNonInferiorityP(base.b, base.c, base.n, margin!);
      const p = sided === "less" ? lowerTail : 1 - lowerTail;
      const noninferior = sided === "less" ? base.tango_95.upper < margin! : base.tango_95.lower > margin!;
      return { ...base, margin, p, noninferior };
    },
  },
  // Geometric-mean ratio first/second against the margin ratio: BCa interval, one-sided Wilcoxon signed-rank p.
  geometric_mean_ratio: {
    cells: 2, kind: "numeric", sided: ["less", "greater"], margin: "required", hypothesis: true,
    run: ({ pairs, pairing, sided, margin, context }) => {
      const value = numericValue(pairing);
      const logRatios = pairs.map(([x, y]) => Math.log(value(x) / value(y)));
      const boot = bcaMean(logRatios, context.resamples, context.seed, context.z);
      const shifted = logRatios.map((r) => r - Math.log(margin!));
      const wilcoxon = wilcoxonSignedRank(sided === "less" ? shifted : shifted.map((r) => -r));
      return {
        n: pairs.length,
        ratio: Math.exp(boot.estimate),
        bca_95: { lower: Math.exp(boot.lower), upper: Math.exp(boot.upper) },
        bca_z0: boot.z0,
        bca_acceleration: boot.acceleration,
        wilcoxon_v: wilcoxon.v,
        wilcoxon_n: wilcoxon.n,
        wilcoxon_z: wilcoxon.z,
        margin,
        p: wilcoxon.p_less,
      };
    },
  },
  // Percentile bootstrap of the mean paired difference first - second; descriptive, no p.
  mean_difference: {
    cells: 2, kind: "numeric", sided: ["two"], margin: "none", hypothesis: false,
    run: ({ pairs, pairing, context }) => {
      const value = numericValue(pairing);
      const diffs = pairs.map(([x, y]) => value(x) - value(y));
      const ci = percentileBootstrap(diffs, (sample) => sample.reduce((s, x) => s + x, 0) / sample.length, context.resamples, context.seed, context.quantiles);
      return { n: pairs.length, mean_difference: ci.estimate, lower: ci.lower, upper: ci.upper };
    },
  },
  // How far a repeat strays from its original: median absolute difference and root mean square log ratio.
  paired_spread: {
    cells: 2, kind: "numeric", sided: ["two"], margin: "none", hypothesis: false,
    run: ({ pairs, pairing }) => {
      const value = numericValue(pairing);
      const logRatios = pairs.map(([x, y]) => Math.log(value(x) / value(y)));
      return {
        n: pairs.length,
        abs_diff_median: median(pairs.map(([x, y]) => Math.abs(value(x) - value(y)))),
        log_ratio_rms: Math.sqrt(logRatios.reduce((s, r) => s + r * r, 0) / pairs.length),
      };
    },
  },
  // Pairs whose results rows agree on a column, such as prompt_sha256.
  column_match: {
    cells: 2, kind: "any", sided: ["two"], margin: "none", hypothesis: false,
    run: ({ pairs, column }) => ({ n: pairs.length, matching: pairs.filter(([x, y]) => x.row[column!] === y.row[column!]).length }),
  },
  // Youden J of first minus second: a Newcombe paired interval per label stratum combined by MOVER; descriptive, no p.
  youden_difference: {
    cells: 2, kind: "any", sided: ["two"], margin: "none", hypothesis: false, allPatches: true,
    run: ({ pairs, context }) => {
      const [wrong, correct] = (["wrong", "correct"] as const).map((label) => {
        const stratum = pairs.filter(([x]) => x.label === label);
        return { n: stratum.length, ...pairedTable(stratum.map(([x]) => x.reject), stratum.map(([, y]) => y.reject)) };
      });
      if (wrong.n === 0 || correct.n === 0) throw new Error(`youden_difference needs wrong and correct patches; got ${wrong.n} wrong and ${correct.n} correct`);
      const youden = (wrongRejects: number, correctRejects: number) => wrongRejects / wrong.n - correctRejects / correct.n;
      const mover = stratifiedPairedYoudenDiff(wrong, correct, context.z);
      return {
        n: pairs.length,
        j_first: youden(wrong.a + wrong.b, correct.a + correct.b),
        j_second: youden(wrong.a + wrong.c, correct.a + correct.c),
        delta_j: mover.estimate,
        mover_95: mover,
        wrong,
        correct,
      };
    },
  },
  // Youden J of one cell, with the Newcombe method-10 interval; p is the one-sided level at which its lower bound is 0.
  youden_above_zero: {
    cells: 1, kind: "any", sided: ["greater"], margin: "none", hypothesis: true, allPatches: true,
    run: ({ units, context }) => {
      const wrong = units.filter((u) => u.label === "wrong");
      const correct = units.filter((u) => u.label === "correct");
      const catches = wrong.filter(rejected).length;
      const falseAlarms = correct.filter(rejected).length;
      const p = youdenAboveZeroP(catches, wrong.length, falseAlarms, correct.length);
      const interval = youdenCi(catches, wrong.length, falseAlarms, correct.length, context.z);
      return { n: units.length, wrong: wrong.length, correct: correct.length, catches, false_alarms: falseAlarms, j: interval.estimate, newcombe_95: interval, p };
    },
  },
};

export const HYPOTHESIS_TESTS = Object.keys(studyTests).filter((name) => studyTests[name].hypothesis);
export const CONTRAST_TESTS = Object.keys(studyTests);
