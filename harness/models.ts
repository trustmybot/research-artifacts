import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PROVIDERS, type Provider, type ProviderModelIds } from "./providers/index.ts";
import type { TranscriptSummary } from "./transcript.ts";

export const MODELS_CONFIG_PATH = join(import.meta.dirname, "models.json");
const TOKENS_PER_PRICE_UNIT = 1_000_000;

export type Model = string;
export type Effort = string;

export interface ModelCell {
  model: Model;
  effort: Effort | null;
}

export interface ModelPrice {
  input: number;
  cachedInput: number;
  output: number;
  cacheWrite?: number;
}

export type TokenUsage = Pick<
  TranscriptSummary,
  "input_tokens" | "cache_read_tokens" | "cache_write_tokens" | "output_tokens"
>;

interface ModelEntry {
  id: Model;
  provider: Provider;
  shortName: string;
  efforts: Effort[];
  price: ModelPrice | null;
  providerModelIds: ProviderModelIds | null;
}

export interface ModelRegistry {
  models: readonly Model[];
  defaultModel: Model;
  efforts: readonly Effort[];
  usage: string;
  isModel(value: string): value is Model;
  isEffort(value: string): value is Effort;
  shortModel(model: Model): string;
  effortsFor(model: Model): readonly Effort[];
  providerOf(model: Model): Provider;
  priceOf(model: Model): ModelPrice | null;
  providerModelIdsOf(model: Model): ProviderModelIds | null;
  isMetered(model: Model): boolean;
  costUsd(model: Model, usage: TokenUsage): number | null;
  parseModels(value: string): ModelCell[] | null;
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string" && item !== "");
}

function isPrice(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function parsePrice(raw: unknown, id: string, path: string): ModelPrice | null {
  if (raw === undefined) return null;
  const price = (raw ?? {}) as Record<string, unknown>;
  const { input, cached_input: cachedInput, output, cache_write: cacheWrite } = price;
  if (!isPrice(input) || !isPrice(cachedInput) || !isPrice(output)) {
    throw new Error(`${path}: model ${id} usd_per_mtok needs non-negative input, cached_input and output`);
  }
  if (cacheWrite === undefined) return { input, cachedInput, output };
  if (!isPrice(cacheWrite)) throw new Error(`${path}: model ${id} usd_per_mtok cache_write must be non-negative`);
  return { input, cachedInput, output, cacheWrite };
}

function parseProviderModelIds(raw: unknown, id: string, efforts: Effort[], path: string): ProviderModelIds | null {
  if (raw === undefined) return null;
  const ids = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? Object.entries(raw) : null;
  const valid = ids?.every(([effort, value]) => efforts.includes(effort) && typeof value === "string" && value !== "");
  if (ids === null || !valid) {
    throw new Error(`${path}: model ${id} provider_model_ids must map efforts from its efforts list to non-empty ids`);
  }
  return Object.fromEntries(ids) as ProviderModelIds;
}

export function tokenCostUsd(price: ModelPrice, usage: TokenUsage): number | null {
  const { input_tokens: input, cache_read_tokens: cached, cache_write_tokens: written, output_tokens: output } = usage;
  if (input === null || cached === null || written === null || output === null) return null;
  if (written > 0 && price.cacheWrite === undefined) return null;
  const writeCost = written === 0 ? 0 : written * (price.cacheWrite ?? 0);
  return (input * price.input + cached * price.cachedInput + writeCost + output * price.output) / TOKENS_PER_PRICE_UNIT;
}

function parseEntry(raw: unknown, path: string): ModelEntry {
  const entry = (raw ?? {}) as Record<string, unknown>;
  const {
    id,
    provider,
    short_name: shortName,
    efforts,
    usd_per_mtok: price,
    provider_model_ids: providerModelIds,
  } = entry;
  if (typeof id !== "string" || id === "" || id.includes(":") || id.includes(",")) {
    throw new Error(`${path}: every model needs an id without ':' or ','`);
  }
  if (typeof provider !== "string" || !Object.hasOwn(PROVIDERS, provider)) {
    throw new Error(`${path}: model ${id} names unknown provider ${String(provider)}; known: ${Object.keys(PROVIDERS).join(", ")}`);
  }
  if (typeof shortName !== "string" || shortName === "") {
    throw new Error(`${path}: model ${id} needs a short_name`);
  }
  if (!isStringList(efforts)) {
    throw new Error(`${path}: model ${id} needs a non-empty efforts list`);
  }
  return {
    id,
    provider: PROVIDERS[provider],
    shortName,
    efforts,
    price: parsePrice(price, id, path),
    providerModelIds: parseProviderModelIds(providerModelIds, id, efforts, path),
  };
}

function parseConfig(text: string, path: string): { entries: ModelEntry[]; defaultModel: Model } {
  const config = JSON.parse(text) as Record<string, unknown>;
  if (!Array.isArray(config.models) || config.models.length === 0) {
    throw new Error(`${path}: models must be a non-empty list`);
  }
  const entries = config.models.map((raw) => parseEntry(raw, path));
  for (const key of ["id", "shortName"] as const) {
    if (new Set(entries.map((entry) => entry[key])).size !== entries.length) {
      throw new Error(`${path}: every model needs a distinct ${key === "id" ? "id" : "short_name"}`);
    }
  }
  const defaultModel = config.default_model;
  if (typeof defaultModel !== "string" || !entries.some((entry) => entry.id === defaultModel)) {
    throw new Error(`${path}: default_model must name a listed model`);
  }
  return { entries, defaultModel };
}

export function loadModelRegistry(path: string = MODELS_CONFIG_PATH): ModelRegistry {
  const { entries, defaultModel } = parseConfig(readFileSync(path, "utf8"), path);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const models = entries.map((entry) => entry.id);
  const efforts = [...new Set(entries.flatMap((entry) => entry.efforts))];
  const entryOf = (model: Model): ModelEntry => {
    const entry = byId.get(model);
    if (entry === undefined) throw new Error(`unknown model ${model}`);
    return entry;
  };
  const isModel = (value: string): value is Model => byId.has(value);

  const parseCell = (raw: string): ModelCell | null => {
    const [model, effort, ...rest] = raw.split(":");
    if (!isModel(model) || rest.length > 0) return null;
    if (effort === undefined) return { model, effort: null };
    return entryOf(model).efforts.includes(effort) ? { model, effort } : null;
  };

  return {
    models,
    defaultModel,
    efforts,
    usage: `a comma list of distinct models from ${models.join(", ")}, each optionally :${efforts.join(", :")}`,
    isModel,
    isEffort: (value: string): value is Effort => efforts.includes(value),
    shortModel: (model) => entryOf(model).shortName,
    effortsFor: (model) => entryOf(model).efforts,
    providerOf: (model) => entryOf(model).provider,
    priceOf: (model) => entryOf(model).price,
    providerModelIdsOf: (model) => entryOf(model).providerModelIds,
    isMetered: (model) => entryOf(model).provider.reportsCostUsd || entryOf(model).price !== null,
    costUsd(model, usage) {
      const { price } = entryOf(model);
      return price === null ? null : tokenCostUsd(price, usage);
    },
    parseModels(value) {
      const cells = value.split(",").map(parseCell);
      if (cells.some((cell) => cell === null)) return null;
      const parsed = cells as ModelCell[];
      if (new Set(parsed.map((cell) => cell.model)).size !== parsed.length) return null;
      return models.flatMap((model) => parsed.filter((cell) => cell.model === model));
    },
  };
}

const registry = loadModelRegistry();

export const MODEL_REGISTRY: ModelRegistry = registry;
export const MODELS: readonly Model[] = registry.models;
export const DEFAULT_MODEL: Model = registry.defaultModel;
export const DEFAULT_PROVIDER: Provider = registry.providerOf(DEFAULT_MODEL);
export const EFFORTS: readonly Effort[] = registry.effortsFor(DEFAULT_MODEL);
export const MODELS_USAGE = registry.usage;
export const isModel = registry.isModel;
export const isEffort = registry.isEffort;
export const shortModel = registry.shortModel;
export const effortsFor = registry.effortsFor;
export const providerOf = registry.providerOf;
export const providerModelIdsOf = registry.providerModelIdsOf;
export const costUsd = registry.costUsd;
export const parseModels = registry.parseModels;

export function formatCell(cell: ModelCell): string {
  return cell.effort === null ? cell.model : `${cell.model}:${cell.effort}`;
}
