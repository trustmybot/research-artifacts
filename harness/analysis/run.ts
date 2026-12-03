import { join } from "node:path";

import {
  joinResults,
  loadLabels,
  patchId,
  readCsv,
  readExclusions,
  scoreJoined,
  withoutExcluded,
  withoutLimitReruns,
  type Label,
  type Row,
} from "./data.ts";
import { reducers } from "./metrics.ts";
import { studyMetrics, studyTests, type Context, type Pair, type Unit } from "./registry.ts";
import type { ContrastSpec, HypothesisSpec, ReducerSpec, StudyAnalysis, TallyField, TallySpec } from "./schema.ts";
import { holm, holmAdjusted, phi, Z975 } from "./stats.ts";

const LABELS: readonly Label[] = ["wrong", "correct"];

export interface StudyResults {
  study: string;
  study_sha256: string;
  seed: number;
  resamples: number;
  z: number;
  quantiles: [number, number];
  inputs: Record<string, string>;
  metrics: Record<string, Record<string, unknown>>;
  hypotheses: Record<string, Record<string, unknown>>;
  holm: Record<string, Record<string, { p: number; threshold: number; reject: boolean; adjusted_p: number }>>;
  exploratory: {
    metrics: Record<string, Record<string, unknown>>;
    contrasts: Record<string, Record<string, unknown>>;
    reducers: Record<string, unknown>;
    tallies: Record<string, Record<string, unknown>>;
  };
}

type Inputs = { record: Record<string, string>; root: string };

function readTable(path: string, inputs: Inputs): Row[] {
  const { rows, sha256 } = readCsv(join(inputs.root, path));
  inputs.record[path] = sha256;
  return rows;
}

const matches = (row: Row, where: Record<string, string> = {}) => Object.entries(where).every(([column, value]) => row[column] === value);

// Each cell's units follow its rows' order in the source file, which fixes every bootstrap's draws.
function buildCells(analysis: StudyAnalysis, inputs: Inputs): Record<string, Unit[]> {
  const { data, outcome } = analysis;
  const labelRows = readTable(data.labels, inputs);
  const labels = loadLabels(labelRows, { key: data.join_key, sets: data.label_sets, column: data.label_column, source: data.labels });
  let exclusions = new Set<string>();
  if (data.exclusions !== undefined) {
    const read = readExclusions(join(inputs.root, data.exclusions));
    inputs.record[data.exclusions] = read.sha256;
    exclusions = read.keys;
  }
  const sources = {
    results: readTable(data.results, inputs),
    baseline: data.baseline === undefined ? [] : readTable(data.baseline, inputs),
  };
  const usable = { results: withoutExcluded(withoutLimitReruns(sources.results), exclusions), baseline: withoutExcluded(withoutLimitReruns(sources.baseline), exclusions) };
  return Object.fromEntries(Object.entries(analysis.cells).map(([name, cell]) => {
    const rows = usable[cell.source].filter((row) => matches(row, cell.where));
    if (rows.length === 0) throw new Error(`cell ${name} matches no row of ${cell.source}`);
    const { joined, orphans } = joinResults(rows, labels, { key: data.join_key, source: `cell ${name}` });
    if (orphans.length > 0) throw new Error(`cell ${name}: ${patchId(orphans[0])} has no label in ${data.labels}`);
    const order = new Map(rows.map((row, index) => [row, index]));
    joined.sort((x, y) => order.get(x.result)! - order.get(y.result)!);
    const scored = scoreJoined(joined, outcome.malformed_as);
    return [name, scored.map((unit, index) => ({ ...unit, row: joined[index].result }))];
  }));
}

const splitByLabel = <T>(units: Unit[], compute: (subset: Unit[]) => T): Record<Label, T> =>
  Object.fromEntries(LABELS.map((label) => [label, compute(units.filter((u) => u.label === label))])) as Record<Label, T>;

// The first cell's units, in its order, each paired with the same patch in the second cell.
function pairUnits(cells: Record<string, Unit[]>, [first, second]: [string, string], label: Label | null): Pair[] {
  const byKey = new Map(cells[second].map((unit) => [unit.key, unit]));
  const pairs: Pair[] = [];
  for (const unit of cells[first]) {
    const other = byKey.get(unit.key);
    if (!other) throw new Error(`cell ${second} has no review of ${patchId(unit.row)}, which cell ${first} has`);
    if (label === null || unit.label === label) pairs.push([unit, other]);
  }
  return pairs;
}

function runContrast(spec: ContrastSpec, cells: Record<string, Unit[]>, context: Context): Record<string, unknown> & { p?: number } {
  const pairing = spec.metric === undefined ? null : studyMetrics[spec.metric].pairing!;
  const label = pairing?.label ?? null;
  const options = { pairing, sided: spec.sided, margin: spec.margin, column: spec.column, context };
  const test = studyTests[spec.test];
  if (test.cells === 1) return test.run({ ...options, units: cells[spec.cell!].filter((unit) => label === null || unit.label === label) });
  return test.run({ ...options, pairs: pairUnits(cells, spec.contrast!, label) });
}

function runReducer(spec: ReducerSpec, cells: Record<string, Unit[]>): unknown {
  const [first, ...rest] = spec.cells;
  const others = rest.map((name) => new Map(cells[name].map((unit) => [unit.key, unit])));
  const reduce = reducers[spec.reducer as keyof typeof reducers] as (repeats: boolean[][]) => unknown;
  const codesOf = (units: Unit[]) => units.map((unit) => [unit.reject, ...others.map((other, i) => {
    const match = other.get(unit.key);
    if (!match) throw new Error(`cell ${rest[i]} has no review of ${patchId(unit.row)}, which cell ${first} has`);
    return match.reject;
  })]);
  return spec.split_by === "label" ? splitByLabel(cells[first], (units) => reduce(codesOf(units))) : reduce(codesOf(cells[first]));
}

function tallyField(rows: Row[], field: TallyField, tables: Record<string, Row[]>): unknown {
  let kept = rows.filter((row) => matches(row, field.where));
  if (field.matching !== undefined) {
    const { table, where } = field.matching;
    const keys = new Set(tables[table].filter((row) => matches(row, where)).map(patchId));
    kept = kept.filter((row) => keys.has(patchId(row)));
  }
  if (field.by === undefined) return kept.length;
  const counts: Record<string, number> = {};
  for (const row of kept) {
    const value = field.by.map((column) => row[column] ?? "").join(":");
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
}

function runTally(spec: TallySpec, tables: Record<string, Row[]>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(spec.fields).map(([name, field]) => [name, tallyField(tables[spec.table], field, tables)]));
}

const roundTo = (p: number, digits: number | undefined) => (digits === undefined ? p : Math.round(p * 10 ** digits) / 10 ** digits);

function holmByFamily(hypotheses: HypothesisSpec[], pOf: Record<string, number>, digits: number | undefined): StudyResults["holm"] {
  const families = [...new Set(hypotheses.flatMap((h) => (h.family === undefined ? [] : [h.family])))];
  return Object.fromEntries(families.map((family) => {
    const members = hypotheses.filter((h) => h.family === family);
    const pvalues = Object.fromEntries(members.map((h) => [h.id, roundTo(pOf[h.id], digits)]));
    const decisions = holm(pvalues, members[0].alpha);
    const adjusted = holmAdjusted(members.map((h) => pvalues[h.id]));
    return [family, Object.fromEntries(members.map((h, i) => [h.id, { ...decisions[h.id], adjusted_p: adjusted[i] }]))];
  }));
}

export function analyzeStudy(analysis: StudyAnalysis, study: { id: string; sha256: string; root: string }): StudyResults {
  const inputs: Inputs = { record: {}, root: study.root };
  const z = analysis.z ?? Z975;
  const quantiles = analysis.bootstrap.quantiles ?? [phi(-z), phi(z)];
  const context: Context = { z, resamples: analysis.bootstrap.resamples, seed: analysis.bootstrap.seed, quantiles: { lower: quantiles[0], upper: quantiles[1] } };
  const cells = buildCells(analysis, inputs);
  const tables = Object.fromEntries(Object.entries(analysis.data.tables).map(([name, path]) => [name, readTable(path, inputs)]));

  const hypothesisMetrics = new Set(analysis.hypotheses.flatMap((h) => (h.metric === undefined ? [] : [h.metric])));
  const confirmatory: StudyResults["metrics"] = {};
  const exploratoryMetrics: StudyResults["metrics"] = {};
  for (const spec of analysis.metrics) {
    const { summarize } = studyMetrics[spec.metric];
    const compute = (units: Unit[]) => (spec.split_by === "label" ? splitByLabel(units, (subset) => summarize(subset, context)) : summarize(units, context));
    const values = Object.fromEntries((spec.cells ?? Object.keys(cells)).map((cell) => [cell, compute(cells[cell])]));
    (hypothesisMetrics.has(spec.metric) ? confirmatory : exploratoryMetrics)[spec.id] = values;
  }

  const tested = Object.fromEntries(analysis.hypotheses.map((h) => [h.id, runContrast(h, cells, context)]));
  const pOf = Object.fromEntries(Object.entries(tested).map(([id, result]) => [id, result.p!]));
  const holmResults = holmByFamily(analysis.hypotheses, pOf, analysis.holm_p_digits);
  const hypotheses = Object.fromEntries(analysis.hypotheses.map((h) => {
    const reject = h.family === undefined ? pOf[h.id] <= h.alpha : holmResults[h.family][h.id].reject;
    return [h.id, { ...h, ...tested[h.id], reject }];
  }));

  return {
    study: study.id,
    study_sha256: study.sha256,
    seed: analysis.bootstrap.seed,
    resamples: analysis.bootstrap.resamples,
    z,
    quantiles,
    inputs: inputs.record,
    metrics: confirmatory,
    hypotheses,
    holm: holmResults,
    exploratory: {
      metrics: exploratoryMetrics,
      contrasts: Object.fromEntries(analysis.contrasts.map((c) => [c.id, { ...c, ...runContrast(c, cells, context) }])),
      reducers: Object.fromEntries(analysis.reducers.map((r) => [r.id, runReducer(r, cells)])),
      tallies: Object.fromEntries(analysis.tallies.map((t) => [t.id, runTally(t, tables)])),
    },
  };
}
