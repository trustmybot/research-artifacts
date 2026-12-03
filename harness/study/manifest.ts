import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";

import { validateAnalysis, type StudyAnalysis } from "../analysis/schema.ts";
import { ARMS, type Arm } from "../conditions/arms.ts";
import { CONDITIONS, MAX_REVIEW_RESERVE_USD, type Condition } from "../gcp/common.ts";
import { formatCell, MODEL_REGISTRY, type Effort, type Model, type ModelCell, type ModelRegistry } from "../models.ts";
import { REPO_ROOT } from "../sources.ts";

export const STUDIES_DIR = "osf";
export const STUDY_FILE = "study.json";
export const NAME_PARTS = ["arm", "model", "repeat"] as const;
// Study IDs follow condition IDs; a study path stays shell- and metadata-safe because GCP passes it to the VM.
const STUDY_ID = /^[a-z][-a-z0-9.]*[a-z0-9]$/;
const STUDY_PATH = /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[\w./-]+\.json$/;
const MAX_REPEAT = 99;
const MAX_SHARDS = 999;

export type NamePart = (typeof NAME_PARTS)[number];

export interface StudyModel {
  model: Model;
  efforts: Effort[];
}

export interface StudyRun {
  patches: string;
  models: StudyModel[];
  arms: Arm[];
  repeats: number[];
  seed: number;
  review_budget_usd: number;
  batch_budget_usd: number;
  unusable_limit?: number;
  shards?: number;
  name_parts: NamePart[];
}

export interface StudyManifest {
  id: string;
  version: string | number;
  condition: Condition;
  run: StudyRun;
  // null when the manifest's analysis is {}, a study that declares no analysis.
  analysis: StudyAnalysis | null;
}

export interface StudyFile {
  manifest: StudyManifest;
  path: string;
  sha256: string;
}

export class StudyError extends Error {
  readonly problems: string[];

  constructor(path: string, problems: string[]) {
    super(`${path}: ${problems.length === 1 ? "1 problem" : `${problems.length} problems`}\n- ${problems.join("\n- ")}`);
    this.problems = problems;
  }
}

const TOP_KEYS = { required: ["id", "version", "condition", "run", "analysis"], optional: [] };
const RUN_KEYS = {
  required: ["patches", "models", "arms", "repeats", "seed", "review_budget_usd", "batch_budget_usd"],
  optional: ["unusable_limit", "shards", "name_parts"],
};
const MODEL_KEYS = { required: ["model", "efforts"], optional: [] };

export const STUDY_OWNED_FLAGS = [
  "condition",
  "seed",
  "patches",
  "models",
  "arms",
  "repeat",
  "batch-budget-usd",
  "review-reserve-usd",
] as const;

export function isStudyPath(value: string): boolean {
  return value.includes("/") || value.endsWith(".json");
}

export function isStudyArg(value: string): boolean {
  return isStudyPath(value) ? STUDY_PATH.test(value) : STUDY_ID.test(value);
}

export function studyPath(idOrPath: string, root: string = REPO_ROOT): string {
  return isStudyPath(idOrPath) ? resolve(root, idOrPath) : join(root, STUDIES_DIR, idOrPath, STUDY_FILE);
}

export function studyFlagConflict(given: readonly string[], manifest: StudyManifest): string | null {
  const owned: readonly string[] = manifest.run.unusable_limit === undefined
    ? STUDY_OWNED_FLAGS
    : [...STUDY_OWNED_FLAGS, "unusable-limit"];
  return owned.find((flag) => given.includes(flag)) ?? null;
}

export function studyConflictMessage(flag: string): string {
  return `--${flag} cannot be passed with --study; the study manifest sets it`;
}

export function studyModelCells(run: StudyRun): ModelCell[] {
  return run.models.flatMap(({ model, efforts }) => efforts.map((effort) => ({ model, effort })));
}

// One `--models` entry per model, bare when it runs more than one effort, for run IDs and API key secrets.
export function studyModelList(run: StudyRun): string {
  return run.models.map(({ model, efforts }) => formatCell({ model, effort: efforts.length === 1 ? efforts[0] : null })).join(",");
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isIntegerIn(value: unknown, min: number, max: number): value is number {
  return Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
}

function distinct<T>(values: readonly T[]): boolean {
  return new Set(values).size === values.length;
}

function checkKeys(
  value: Record<string, unknown>,
  where: string,
  keys: { required: readonly string[]; optional: readonly string[] },
  problems: string[],
): void {
  for (const key of keys.required) {
    if (!Object.hasOwn(value, key)) problems.push(`${where} is missing required field ${key}`);
  }
  const known = [...keys.required, ...keys.optional];
  for (const key of Object.keys(value)) {
    if (!known.includes(key)) problems.push(`${where} has unknown key ${key}`);
  }
}

function checkModels(raw: unknown, registry: ModelRegistry, problems: string[]): StudyModel[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    problems.push("run.models must be a non-empty list of {model, efforts}");
    return [];
  }
  const models: StudyModel[] = [];
  raw.forEach((entry, index) => {
    const where = `run.models[${index}]`;
    if (!isObject(entry)) {
      problems.push(`${where} must be an object {model, efforts}`);
      return;
    }
    checkKeys(entry, where, MODEL_KEYS, problems);
    const { model, efforts } = entry;
    if (typeof model !== "string" || !registry.isModel(model)) {
      problems.push(`${where}.model ${JSON.stringify(model)} is not in models.json; known: ${registry.models.join(", ")}`);
      return;
    }
    if (!Array.isArray(efforts) || efforts.length === 0 || !distinct(efforts)) {
      problems.push(`${where}.efforts must be a non-empty list of distinct efforts`);
      return;
    }
    const allowed = registry.effortsFor(model);
    const unknown = efforts.filter((effort) => typeof effort !== "string" || !allowed.includes(effort));
    for (const effort of unknown) {
      problems.push(`${where}.efforts ${JSON.stringify(effort)} is not an effort of ${model}; known: ${allowed.join(", ")}`);
    }
    if (unknown.length === 0) models.push({ model, efforts: efforts as Effort[] });
  });
  if (!distinct(models.map(({ model }) => model))) problems.push("run.models lists a model more than once");
  return models;
}

function checkArms(raw: unknown, problems: string[]): Arm[] {
  if (!Array.isArray(raw) || raw.length === 0 || !distinct(raw)) {
    problems.push("run.arms must be a non-empty list of distinct arms");
    return [];
  }
  const unknown = raw.filter((arm) => typeof arm !== "string" || !ARMS.includes(arm));
  for (const arm of unknown) problems.push(`run.arms ${JSON.stringify(arm)} is not in conditions/arms.json; known: ${ARMS.join(", ")}`);
  return unknown.length === 0 ? (raw as Arm[]) : [];
}

function checkRepeats(raw: unknown, problems: string[]): number[] {
  if (isIntegerIn(raw, 1, MAX_REPEAT)) return Array.from({ length: raw }, (_, index) => index + 1);
  const isList = Array.isArray(raw) && raw.length > 0 && distinct(raw) && raw.every((repeat) => isIntegerIn(repeat, 1, MAX_REPEAT));
  if (isList) return [...(raw as number[])].sort((a, b) => a - b);
  problems.push(`run.repeats must be a count from 1 to ${MAX_REPEAT} or a non-empty list of distinct repeat numbers from 1 to ${MAX_REPEAT}`);
  return [];
}

function checkPatches(raw: unknown, root: string, problems: string[]): string {
  if (typeof raw !== "string" || raw === "" || isAbsolute(raw)) {
    problems.push("run.patches must be a repo-relative path");
    return "";
  }
  const path = resolve(root, raw);
  if (relative(root, path).startsWith("..")) {
    problems.push(`run.patches ${raw} is outside the repo`);
  } else if (!existsSync(path) || !statSync(path).isFile()) {
    problems.push(`run.patches ${raw} does not exist`);
  }
  return raw;
}

function varyingParts(run: Pick<StudyRun, "models" | "arms" | "repeats">): NamePart[] {
  const counts: Record<NamePart, number> = { arm: run.arms.length, model: run.models.length, repeat: run.repeats.length };
  return NAME_PARTS.filter((part) => counts[part] > 1);
}

function checkNameParts(raw: unknown, varying: NamePart[], problems: string[]): NamePart[] {
  if (raw === undefined) return varying;
  const isList = Array.isArray(raw) && distinct(raw) && raw.every((part) => NAME_PARTS.includes(part));
  if (!isList) {
    problems.push(`run.name_parts must be a list of distinct parts from ${NAME_PARTS.join(", ")}`);
    return varying;
  }
  const parts = raw as NamePart[];
  for (const part of varying.filter((part) => !parts.includes(part))) {
    problems.push(`run.name_parts must include ${part}, which takes more than one value, so run names stay distinct`);
  }
  return NAME_PARTS.filter((part) => parts.includes(part));
}

function checkRun(raw: unknown, root: string, registry: ModelRegistry, problems: string[]): StudyRun {
  const run = isObject(raw) ? raw : {};
  if (!isObject(raw)) problems.push("run must be an object");
  else checkKeys(run, "run", RUN_KEYS, problems);
  const models = checkModels(run.models, registry, problems);
  const arms = checkArms(run.arms, problems);
  const repeats = checkRepeats(run.repeats, problems);
  const { seed, review_budget_usd: reviewBudget, batch_budget_usd: batchBudget, unusable_limit: unusableLimit, shards } = run;
  if (!isIntegerIn(seed, 0, Number.MAX_SAFE_INTEGER)) problems.push("run.seed must be a non-negative integer");
  if (!isPositiveNumber(reviewBudget) || reviewBudget > MAX_REVIEW_RESERVE_USD) {
    problems.push(`run.review_budget_usd must be above 0 and at most ${MAX_REVIEW_RESERVE_USD}, the cap on each review`);
  }
  if (!isPositiveNumber(batchBudget)) problems.push("run.batch_budget_usd must be a positive number");
  if (isPositiveNumber(reviewBudget) && isPositiveNumber(batchBudget) && reviewBudget > batchBudget) {
    problems.push("run.review_budget_usd is above run.batch_budget_usd, so the meter would dispatch no review");
  }
  if (unusableLimit !== undefined && !isIntegerIn(unusableLimit, 1, Number.MAX_SAFE_INTEGER)) {
    problems.push("run.unusable_limit must be a positive integer");
  }
  if (shards !== undefined && !isIntegerIn(shards, 2, MAX_SHARDS)) problems.push(`run.shards must be an integer from 2 to ${MAX_SHARDS}`);
  return {
    patches: checkPatches(run.patches, root, problems),
    models,
    arms,
    repeats,
    seed: seed as number,
    review_budget_usd: reviewBudget as number,
    batch_budget_usd: batchBudget as number,
    ...(unusableLimit === undefined ? {} : { unusable_limit: unusableLimit as number }),
    ...(shards === undefined ? {} : { shards: shards as number }),
    name_parts: checkNameParts(run.name_parts, varyingParts({ models, arms, repeats }), problems),
  };
}

export function validateStudy(
  raw: unknown,
  { root = REPO_ROOT, registry = MODEL_REGISTRY, expectedId = null }: { root?: string; registry?: ModelRegistry; expectedId?: string | null } = {},
): { manifest: StudyManifest; problems: string[] } {
  const problems: string[] = [];
  const top = isObject(raw) ? raw : {};
  if (!isObject(raw)) problems.push("the manifest must be a JSON object");
  else checkKeys(top, "the manifest", TOP_KEYS, problems);
  const { id, version, condition, analysis } = top;
  if (typeof id !== "string" || !STUDY_ID.test(id)) problems.push(`id must match ${STUDY_ID}`);
  else if (expectedId !== null && id !== expectedId) problems.push(`id ${id} does not match its directory ${expectedId}`);
  const versionIsValid = (typeof version === "string" && version !== "") || isIntegerIn(version, 1, Number.MAX_SAFE_INTEGER);
  if (!versionIsValid) problems.push("version must be a non-empty string or a positive integer");
  if (typeof condition !== "string" || !CONDITIONS.includes(condition)) {
    problems.push(`condition ${JSON.stringify(condition)} is not in conditions.json`);
  }
  const checkedAnalysis = Object.hasOwn(top, "analysis") ? validateAnalysis(analysis, root) : { analysis: null, problems: [] };
  problems.push(...checkedAnalysis.problems);
  const run = Object.hasOwn(top, "run") ? checkRun(top.run, root, registry, problems) : checkRun({}, root, registry, []);
  return {
    manifest: {
      id: id as string,
      version: version as string | number,
      condition: condition as Condition,
      run,
      analysis: checkedAnalysis.analysis,
    },
    problems,
  };
}

export function readStudy(idOrPath: string, { root = REPO_ROOT, registry = MODEL_REGISTRY } = {}): StudyFile {
  const path = studyPath(idOrPath, root);
  let bytes: Buffer;
  let raw: unknown;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    throw new StudyError(path, [`cannot read the manifest: ${(error as Error).message}`]);
  }
  try {
    raw = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    throw new StudyError(path, [`the manifest is not valid JSON: ${(error as Error).message}`]);
  }
  const expectedId = isStudyPath(idOrPath) ? null : idOrPath;
  const { manifest, problems } = validateStudy(raw, { root, registry, expectedId });
  if (problems.length > 0) throw new StudyError(path, problems);
  return { manifest, path, sha256: createHash("sha256").update(bytes).digest("hex") };
}

export function loadStudy(idOrPath: string, options: { root?: string; registry?: ModelRegistry } = {}): StudyManifest {
  return readStudy(idOrPath, options).manifest;
}
