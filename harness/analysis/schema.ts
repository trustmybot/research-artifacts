import { isAbsolute, relative, resolve } from "node:path";

import { JOIN_KEYS, MALFORMED_AS, type JoinKey, type MalformedAs } from "./data.ts";
import { reducers } from "./metrics.ts";
import { CONTRAST_TESTS, HYPOTHESIS_TESTS, PAIRED_METRICS, SIDED, studyMetrics, studyTests, type Sided, type StudyTest } from "./registry.ts";

export const SOURCES = ["results", "baseline"] as const;
export type Source = (typeof SOURCES)[number];
export const SPLITS = ["label"] as const;
export type Split = (typeof SPLITS)[number];

export interface AnalysisData {
  results: string;
  baseline?: string;
  labels: string;
  label_sets: string[];
  label_column: string;
  join_key: JoinKey;
  exclusions?: string;
  tables: Record<string, string>;
}

export interface CellSpec {
  source: Source;
  where: Record<string, string>;
}

export interface MetricSpec {
  id: string;
  metric: string;
  cells?: string[];
  split_by?: Split;
}

// A two-cell test names its cells in `contrast`, a one-cell test its cell in `cell`.
export interface ContrastSpec {
  id: string;
  metric?: string;
  test: string;
  contrast?: [string, string];
  cell?: string;
  sided: Sided;
  margin?: number;
  column?: string;
}

export interface HypothesisSpec extends ContrastSpec {
  claim?: string;
  alpha: number;
  family?: string;
}

export interface ReducerSpec {
  id: string;
  reducer: string;
  cells: string[];
  split_by?: Split;
}

export interface TallyField {
  where?: Record<string, string>;
  matching?: { table: string; where?: Record<string, string> };
  by?: string[];
}

export interface TallySpec {
  id: string;
  table: string;
  fields: Record<string, TallyField>;
}

export interface StudyAnalysis {
  data: AnalysisData;
  outcome: { malformed_as: MalformedAs };
  cells: Record<string, CellSpec>;
  z?: number;
  bootstrap: { resamples: number; seed: number; quantiles?: [number, number] };
  holm_p_digits?: number;
  metrics: MetricSpec[];
  hypotheses: HypothesisSpec[];
  contrasts: ContrastSpec[];
  reducers: ReducerSpec[];
  tallies: TallySpec[];
}

type Keys = { required: readonly string[]; optional: readonly string[] };

const ANALYSIS_KEYS: Keys = {
  required: ["data", "outcome", "cells", "bootstrap", "metrics", "hypotheses"],
  optional: ["z", "holm_p_digits", "contrasts", "reducers", "tallies"],
};
const DATA_KEYS: Keys = { required: ["results", "labels", "join_key"], optional: ["baseline", "label_sets", "label_column", "exclusions", "tables"] };
const OUTCOME_KEYS: Keys = { required: ["malformed_as"], optional: [] };
const CELL_KEYS: Keys = { required: ["where"], optional: ["source"] };
const BOOTSTRAP_KEYS: Keys = { required: ["resamples", "seed"], optional: ["quantiles"] };
const METRIC_KEYS: Keys = { required: ["id", "metric"], optional: ["cells", "split_by"] };
const CONTRAST_KEYS: Keys = { required: ["id", "test"], optional: ["metric", "contrast", "cell", "sided", "margin", "column"] };
const HYPOTHESIS_KEYS: Keys = { required: ["id", "test", "sided", "alpha"], optional: ["claim", "metric", "contrast", "cell", "margin", "family"] };
const REDUCER_KEYS: Keys = { required: ["id", "reducer", "cells"], optional: ["split_by"] };
const TALLY_KEYS: Keys = { required: ["id", "table", "fields"], optional: [] };
const FIELD_KEYS: Keys = { required: [], optional: ["where", "matching", "by"] };
const MATCHING_KEYS: Keys = { required: ["table"], optional: ["where"] };
const MAX_P_DIGITS = 15;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const isName = (value: unknown): value is string => typeof value === "string" && value !== "";
const isFraction = (value: unknown): value is number => typeof value === "number" && value > 0 && value < 1;
const isCount = (value: unknown, min: number): value is number => Number.isSafeInteger(value) && (value as number) >= min;

function checkKeys(value: Record<string, unknown>, where: string, keys: Keys, problems: string[]): void {
  for (const key of keys.required) if (!Object.hasOwn(value, key)) problems.push(`${where} is missing required field ${key}`);
  const known = [...keys.required, ...keys.optional];
  for (const key of Object.keys(value)) if (!known.includes(key)) problems.push(`${where} has unknown key ${key}`);
}

function objectAt(raw: unknown, where: string, keys: Keys, problems: string[]): Record<string, unknown> {
  if (!isObject(raw)) {
    problems.push(`${where} must be an object`);
    return {};
  }
  checkKeys(raw, where, keys, problems);
  return raw;
}

function entryAt(raw: unknown, where: string, keys: Keys, problems: string[]): Record<string, unknown> {
  const entry = objectAt(raw, where, keys, problems);
  if (Object.hasOwn(entry, "id") && !isName(entry.id)) problems.push(`${where}.id must be a non-empty string`);
  return entry;
}

function listAt(raw: unknown, where: string, problems: string[], optional = false): unknown[] {
  if (raw === undefined && optional) return [];
  if (!Array.isArray(raw)) {
    problems.push(`${where} must be a list`);
    return [];
  }
  return raw;
}

function checkPath(raw: unknown, where: string, root: string, problems: string[]): string {
  if (!isName(raw) || isAbsolute(raw)) {
    problems.push(`${where} must be a repo-relative path`);
    return "";
  }
  if (relative(root, resolve(root, raw)).startsWith("..")) problems.push(`${where} ${raw} is outside the repo`);
  return raw;
}

function checkWhere(raw: unknown, where: string, problems: string[]): Record<string, string> {
  if (!isObject(raw) || !Object.values(raw).every((value) => typeof value === "string")) {
    problems.push(`${where} must be an object of column names to string values`);
    return {};
  }
  return raw as Record<string, string>;
}

function known(value: unknown, names: readonly string[], where: string, what: string, problems: string[]): value is string {
  if (typeof value === "string" && names.includes(value)) return true;
  problems.push(`${where} ${JSON.stringify(value)} is not a known ${what}; valid: ${names.join(", ")}`);
  return false;
}

function checkData(raw: unknown, root: string, problems: string[]): AnalysisData {
  const data = objectAt(raw, "analysis.data", DATA_KEYS, problems);
  const path = (key: string) => checkPath(data[key], `analysis.data.${key}`, root, problems);
  const optionalPath = (key: string) => (data[key] === undefined ? undefined : path(key));
  if (data.join_key !== undefined) known(data.join_key, JOIN_KEYS, "analysis.data.join_key", "join key", problems);
  const sets = data.label_sets ?? ["main"];
  if (!Array.isArray(sets) || sets.length === 0 || !sets.every(isName)) problems.push("analysis.data.label_sets must be a non-empty list of set names");
  if (data.label_column !== undefined && !isName(data.label_column)) problems.push("analysis.data.label_column must be a column name");
  const tables: Record<string, string> = {};
  if (data.tables !== undefined) {
    if (!isObject(data.tables)) problems.push("analysis.data.tables must be an object of table names to paths");
    else for (const [name, value] of Object.entries(data.tables)) tables[name] = checkPath(value, `analysis.data.tables.${name}`, root, problems);
  }
  const baseline = optionalPath("baseline");
  const exclusions = optionalPath("exclusions");
  return {
    results: path("results"),
    ...(baseline === undefined ? {} : { baseline }),
    labels: path("labels"),
    label_sets: sets as string[],
    label_column: (data.label_column as string | undefined) ?? "label",
    join_key: data.join_key as JoinKey,
    ...(exclusions === undefined ? {} : { exclusions }),
    tables,
  };
}

function checkCells(raw: unknown, hasBaseline: boolean, problems: string[]): Record<string, CellSpec> {
  if (!isObject(raw) || Object.keys(raw).length === 0) {
    problems.push("analysis.cells must be a non-empty object of cell names to {source?, where}");
    return {};
  }
  const cells: Record<string, CellSpec> = {};
  for (const [name, value] of Object.entries(raw)) {
    const where = `analysis.cells.${name}`;
    const cell = objectAt(value, where, CELL_KEYS, problems);
    const source = cell.source ?? "results";
    if (known(source, SOURCES, `${where}.source`, "source", problems) && source === "baseline" && !hasBaseline) {
      problems.push(`${where}.source is baseline but analysis.data has no baseline`);
    }
    cells[name] = { source: source as Source, where: checkWhere(cell.where, `${where}.where`, problems) };
  }
  return cells;
}

function checkBootstrap(raw: unknown, problems: string[]): StudyAnalysis["bootstrap"] {
  const bootstrap = objectAt(raw, "analysis.bootstrap", BOOTSTRAP_KEYS, problems);
  const { resamples, seed, quantiles } = bootstrap;
  if (!isCount(resamples, 1)) problems.push("analysis.bootstrap.resamples must be a positive integer");
  if (!isCount(seed, 0)) problems.push("analysis.bootstrap.seed must be a non-negative integer");
  const validQuantiles = Array.isArray(quantiles) && quantiles.length === 2 && quantiles.every(isFraction) && quantiles[0] < quantiles[1];
  if (quantiles !== undefined && !validQuantiles) problems.push("analysis.bootstrap.quantiles must be [lower, upper] with 0 < lower < upper < 1");
  return { resamples: resamples as number, seed: seed as number, ...(quantiles === undefined ? {} : { quantiles: quantiles as [number, number] }) };
}

function checkCellList(raw: unknown, where: string, cells: Record<string, CellSpec>, min: number, problems: string[]): string[] {
  if (!Array.isArray(raw) || raw.length < min || new Set(raw).size !== raw.length) {
    problems.push(`${where} must be a list of at least ${min} distinct cell names`);
    return [];
  }
  return raw.filter((cell) => known(cell, Object.keys(cells), where, "cell", problems)) as string[];
}

function checkSplit(raw: unknown, where: string, problems: string[]): Split | undefined {
  if (raw === undefined) return undefined;
  return known(raw, SPLITS, where, "split", problems) ? (raw as Split) : undefined;
}

function checkMetric(raw: unknown, where: string, cells: Record<string, CellSpec>, problems: string[]): MetricSpec {
  const entry = entryAt(raw, where, METRIC_KEYS, problems);
  if (entry.metric !== undefined) known(entry.metric, Object.keys(studyMetrics), `${where}.metric`, "metric", problems);
  const split = checkSplit(entry.split_by, `${where}.split_by`, problems);
  return {
    id: entry.id as string,
    metric: entry.metric as string,
    ...(entry.cells === undefined ? {} : { cells: checkCellList(entry.cells, `${where}.cells`, cells, 1, problems) }),
    ...(split === undefined ? {} : { split_by: split }),
  };
}

function checkContrast(raw: unknown, where: string, cells: Record<string, CellSpec>, hypothesis: boolean, problems: string[]): HypothesisSpec {
  const entry = entryAt(raw, where, hypothesis ? HYPOTHESIS_KEYS : CONTRAST_KEYS, problems);
  const tests = hypothesis ? HYPOTHESIS_TESTS : CONTRAST_TESTS;
  const testKnown = entry.test !== undefined && known(entry.test, tests, `${where}.test`, hypothesis ? "hypothesis test" : "contrast test", problems);
  const test = testKnown ? studyTests[entry.test as string] : null;
  const contrast = checkTestCells(entry, where, test, cells, problems);
  if (entry.metric !== undefined && known(entry.metric, PAIRED_METRICS, `${where}.metric`, "paired metric", problems) && test !== null && test.kind !== "any") {
    const kind = studyMetrics[entry.metric as string].pairing!.kind;
    if (kind !== test.kind) problems.push(`${where}.test ${entry.test} needs a ${test.kind} metric, but ${entry.metric} is ${kind}`);
  }
  if (test !== null && test.kind !== "any" && entry.metric === undefined) problems.push(`${where} is missing required field metric`);
  if (test?.allPatches && entry.metric !== undefined) problems.push(`${where}.metric is not used by ${entry.test}, which compares every patch`);
  const sided = entry.sided ?? "two";
  if (known(sided, SIDED, `${where}.sided`, "side", problems) && test !== null && !test.sided.includes(sided as Sided)) {
    problems.push(`${where}.sided ${sided} is not allowed for ${entry.test}; allowed: ${test.sided.join(", ")}`);
  }
  if (test?.margin === "required" && (typeof entry.margin !== "number" || !Number.isFinite(entry.margin))) problems.push(`${where}.margin must be a number for ${entry.test}`);
  if (test?.margin === "none" && entry.margin !== undefined) problems.push(`${where}.margin is not used by ${entry.test}`);
  if (entry.test === "column_match" && !isName(entry.column)) problems.push(`${where}.column must name the results column column_match compares`);
  if (entry.test !== "column_match" && entry.column !== undefined) problems.push(`${where}.column is used only by column_match`);
  if (hypothesis) {
    if (!isFraction(entry.alpha)) problems.push(`${where}.alpha must be above 0 and below 1`);
    if (entry.family !== undefined && !isName(entry.family)) problems.push(`${where}.family must be a non-empty string`);
    if (entry.claim !== undefined && typeof entry.claim !== "string") problems.push(`${where}.claim must be a string`);
  }
  return { ...(entry as unknown as HypothesisSpec), sided: sided as Sided, ...(entry.contrast === undefined ? {} : { contrast: contrast as [string, string] }) };
}

// A two-cell test takes `contrast` and no `cell`, a one-cell test `cell` and no `contrast`.
function checkTestCells(entry: Record<string, unknown>, where: string, test: StudyTest | null, cells: Record<string, CellSpec>, problems: string[]): string[] {
  const isPair = Array.isArray(entry.contrast) && entry.contrast.length === 2;
  if (entry.contrast !== undefined && !isPair) problems.push(`${where}.contrast must name two distinct cells, first and second`);
  const contrast = isPair ? checkCellList(entry.contrast, `${where}.contrast`, cells, 2, problems) : [];
  if (entry.cell !== undefined) known(entry.cell, Object.keys(cells), `${where}.cell`, "cell", problems);
  if (test === null) {
    if (entry.contrast === undefined && entry.cell === undefined) problems.push(`${where} is missing required field contrast or cell`);
    return contrast;
  }
  const [used, unused] = test.cells === 1 ? ["cell", "contrast"] : ["contrast", "cell"];
  if (entry[used] === undefined) problems.push(`${where} is missing required field ${used}`);
  if (entry[unused] !== undefined) problems.push(`${where}.${unused} is not used by ${entry.test}, which tests ${test.cells === 1 ? "one cell, named in cell" : "two cells, named in contrast"}`);
  return contrast;
}

function checkReducer(raw: unknown, where: string, cells: Record<string, CellSpec>, problems: string[]): ReducerSpec {
  const entry = entryAt(raw, where, REDUCER_KEYS, problems);
  if (entry.reducer !== undefined) known(entry.reducer, Object.keys(reducers), `${where}.reducer`, "reducer", problems);
  const split = checkSplit(entry.split_by, `${where}.split_by`, problems);
  return {
    id: entry.id as string,
    reducer: entry.reducer as string,
    cells: checkCellList(entry.cells, `${where}.cells`, cells, 2, problems),
    ...(split === undefined ? {} : { split_by: split }),
  };
}

function checkTally(raw: unknown, where: string, tables: Record<string, string>, problems: string[]): TallySpec {
  const entry = entryAt(raw, where, TALLY_KEYS, problems);
  const tableNames = Object.keys(tables);
  if (entry.table !== undefined) known(entry.table, tableNames, `${where}.table`, "table of analysis.data.tables", problems);
  const fields: Record<string, TallyField> = {};
  if (!isObject(entry.fields) || Object.keys(entry.fields).length === 0) problems.push(`${where}.fields must be a non-empty object of output names to counts`);
  else {
    for (const [name, value] of Object.entries(entry.fields)) {
      const at = `${where}.fields.${name}`;
      const field = objectAt(value, at, FIELD_KEYS, problems);
      if (field.where !== undefined) checkWhere(field.where, `${at}.where`, problems);
      if (field.by !== undefined && (!Array.isArray(field.by) || field.by.length === 0 || !field.by.every(isName))) problems.push(`${at}.by must be a non-empty list of column names`);
      if (field.matching !== undefined) {
        const matching = objectAt(field.matching, `${at}.matching`, MATCHING_KEYS, problems);
        if (matching.table !== undefined) known(matching.table, tableNames, `${at}.matching.table`, "table of analysis.data.tables", problems);
        if (matching.where !== undefined) checkWhere(matching.where, `${at}.matching.where`, problems);
      }
      fields[name] = field as TallyField;
    }
  }
  return { id: entry.id as string, table: entry.table as string, fields };
}

function checkIds(entries: Array<{ id: unknown }>, problems: string[]): void {
  const seen = new Set<string>();
  for (const { id } of entries) {
    if (!isName(id)) continue;
    if (seen.has(id)) problems.push(`analysis id ${id} is used more than once`);
    seen.add(id);
  }
}

function checkFamilies(hypotheses: HypothesisSpec[], problems: string[]): void {
  const alphas = new Map<string, number>();
  for (const { family, alpha } of hypotheses) {
    if (family === undefined) continue;
    if (alphas.has(family) && alphas.get(family) !== alpha) problems.push(`analysis.hypotheses family ${family} mixes alpha levels; Holm needs one alpha per family`);
    alphas.set(family, alpha);
  }
}

// An empty object declares no analysis, so a manifest that only runs a batch stays valid; analyze.ts refuses it.
export function validateAnalysis(raw: unknown, root: string): { analysis: StudyAnalysis | null; problems: string[] } {
  const problems: string[] = [];
  if (!isObject(raw)) return { analysis: null, problems: ["analysis must be an object"] };
  if (Object.keys(raw).length === 0) return { analysis: null, problems };
  checkKeys(raw, "analysis", ANALYSIS_KEYS, problems);
  const data = checkData(raw.data, root, problems);
  const outcome = objectAt(raw.outcome, "analysis.outcome", OUTCOME_KEYS, problems);
  if (outcome.malformed_as !== undefined) known(outcome.malformed_as, MALFORMED_AS, "analysis.outcome.malformed_as", "malformed_as", problems);
  const cells = checkCells(raw.cells, data.baseline !== undefined, problems);
  if (raw.z !== undefined && !(typeof raw.z === "number" && raw.z > 0 && Number.isFinite(raw.z))) problems.push("analysis.z must be a positive number");
  if (raw.holm_p_digits !== undefined && !(isCount(raw.holm_p_digits, 1) && raw.holm_p_digits <= MAX_P_DIGITS)) {
    problems.push(`analysis.holm_p_digits must be an integer from 1 to ${MAX_P_DIGITS}`);
  }
  const bootstrap = checkBootstrap(raw.bootstrap, problems);
  const metricList = listAt(raw.metrics, "analysis.metrics", problems).map((entry, i) => checkMetric(entry, `analysis.metrics[${i}]`, cells, problems));
  const hypotheses = listAt(raw.hypotheses, "analysis.hypotheses", problems).map((entry, i) => checkContrast(entry, `analysis.hypotheses[${i}]`, cells, true, problems));
  const contrasts = listAt(raw.contrasts, "analysis.contrasts", problems, true).map((entry, i) => checkContrast(entry, `analysis.contrasts[${i}]`, cells, false, problems));
  const reducerList = listAt(raw.reducers, "analysis.reducers", problems, true).map((entry, i) => checkReducer(entry, `analysis.reducers[${i}]`, cells, problems));
  const tallies = listAt(raw.tallies, "analysis.tallies", problems, true).map((entry, i) => checkTally(entry, `analysis.tallies[${i}]`, data.tables, problems));
  checkIds([...metricList, ...hypotheses, ...contrasts, ...reducerList, ...tallies], problems);
  checkFamilies(hypotheses, problems);
  return {
    analysis: {
      data,
      outcome: { malformed_as: outcome.malformed_as as MalformedAs },
      cells,
      ...(raw.z === undefined ? {} : { z: raw.z as number }),
      bootstrap,
      ...(raw.holm_p_digits === undefined ? {} : { holm_p_digits: raw.holm_p_digits as number }),
      metrics: metricList,
      hypotheses,
      contrasts,
      reducers: reducerList,
      tallies,
    },
    problems,
  };
}
