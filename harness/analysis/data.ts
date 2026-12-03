import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export type Row = Record<string, string>;
export type Label = "wrong" | "correct";
export type JoinKey = "patch_sha256" | "instance_id";
export type MalformedAs = "reject" | "accept";
export type Outcome = "accept" | "reject";

export const JOIN_KEYS: readonly JoinKey[] = ["patch_sha256", "instance_id"];
export const MALFORMED_AS: readonly MalformedAs[] = ["reject", "accept"];

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

// RFC 4180: comma-separated, CRLF or LF records, fields optionally double-quoted with "" as an escaped quote.
export function parseCsv(text: string, source = "csv"): Row[] {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  let fieldStarted = false;
  const endRecord = () => {
    record.push(field);
    records.push(record);
    record = [];
    field = "";
    fieldStarted = false;
  };
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') {
      if (field !== "") throw new Error(`${source}: record ${records.length + 1} has a quote inside an unquoted field`);
      quoted = true;
      fieldStarted = true;
    } else if (ch === ",") { record.push(field); field = ""; fieldStarted = true; }
    else if (ch === "\n") endRecord();
    else if (ch === "\r" && body[i + 1] === "\n") { endRecord(); i++; }
    else { field += ch; fieldStarted = true; }
  }
  if (quoted) throw new Error(`${source}: unterminated quoted field in record ${records.length + 1}`);
  if (fieldStarted || record.length) endRecord();
  if (records.length === 0) return [];
  const [header, ...rest] = records;
  return rest.map((r, i) => {
    if (r.length !== header.length) throw new Error(`${source}: record ${i + 2} has ${r.length} fields, the header has ${header.length}`);
    return Object.fromEntries(header.map((h, j) => [h, r[j]]));
  });
}

export function readCsv(path: string): { rows: Row[]; sha256: string } {
  const text = readFileSync(path, "utf8");
  return { rows: parseCsv(text, path), sha256: sha256(text) };
}

export type PatchLabel = { key: string; instance_id: string; agent_id: string; patch_sha256: string; label: Label; row: Row };

const isLabel = (x: string): x is Label => x === "wrong" || x === "correct";

export function assertJoinKey(key: string): asserts key is JoinKey {
  if (!(JOIN_KEYS as readonly string[]).includes(key)) throw new Error(`unknown join key "${key}"; valid: ${JOIN_KEYS.join(", ")}`);
}

export function assertMalformedAs(value: string): asserts value is MalformedAs {
  if (!(MALFORMED_AS as readonly string[]).includes(value)) throw new Error(`unknown malformed_as "${value}"; valid: ${MALFORMED_AS.join(", ")}`);
}

function keyOf(row: Row, key: JoinKey, source: string): string {
  const value = row[key] ?? "";
  if (value === "") throw new Error(`${source}: a row has no ${key}`);
  return value;
}

// Labels of the given sets, keyed by `key` and read from `column`; each patch must be labelled wrong or correct exactly once.
export function loadLabels(rows: Row[], options: { key: JoinKey; sets?: string[]; column?: string; source?: string }): Map<string, PatchLabel> {
  const { key, sets = ["main"], column = "label", source = "labels" } = options;
  assertJoinKey(key);
  const byKey = new Map<string, PatchLabel>();
  for (const row of rows.filter((r) => sets.includes(r.set))) {
    const k = keyOf(row, key, source);
    const label = row[column];
    if (byKey.has(k)) throw new Error(`${source}: duplicate ${sets.join(" or ")} label for ${key} ${k}`);
    if (!isLabel(label)) throw new Error(`${source}: ${key} ${k} has ${column} "${label ?? ""}", expected wrong or correct`);
    byKey.set(k, { key: k, instance_id: row.instance_id, agent_id: row.agent_id, patch_sha256: row.patch_sha256, label, row });
  }
  return byKey;
}

export const patchId = (row: { instance_id?: string; agent_id?: string }) => `${row.instance_id}|${row.agent_id}`;

// An exclusions file is a JSON array of {instance_id, agent_id}; the set holds "instance_id|agent_id".
export function readExclusions(path: string): { keys: Set<string>; sha256: string } {
  const text = readFileSync(path, "utf8");
  const entries: unknown = JSON.parse(text);
  if (!Array.isArray(entries)) throw new Error(`${path}: expected a JSON array`);
  const keys = new Set<string>();
  for (const entry of entries as Record<string, unknown>[]) {
    if (typeof entry?.instance_id !== "string" || typeof entry?.agent_id !== "string") throw new Error(`${path}: an entry lacks a string instance_id and agent_id`);
    keys.add(patchId(entry as { instance_id: string; agent_id: string }));
  }
  return { keys, sha256: sha256(text) };
}

export const withoutExcluded = <T extends Row>(rows: T[], exclusions: Set<string>): T[] =>
  rows.filter((r) => !exclusions.has(patchId(r)));

// A row with a non-blank limit_rerun_of is a re-run after a cost or time limit, not a main review.
export const withoutLimitReruns = (rows: Row[]): Row[] => rows.filter((r) => (r.limit_rerun_of ?? "").trim() === "");

export type Joined = { key: string; label: PatchLabel; result: Row };

// Joins each result to its label by `key`. Results whose key has no label are returned as orphans, labels with no
// result as missing; a key with two results throws.
export function joinResults(results: Row[], labels: Map<string, PatchLabel>, options: { key: JoinKey; source?: string }): { joined: Joined[]; missing: PatchLabel[]; orphans: Row[] } {
  const { key, source = "results" } = options;
  assertJoinKey(key);
  const byKey = new Map<string, Row>();
  const orphans: Row[] = [];
  for (const row of results) {
    const k = keyOf(row, key, source);
    if (!labels.has(k)) { orphans.push(row); continue; }
    if (byKey.has(k)) throw new Error(`${source}: duplicate result for ${key} ${k}`);
    byKey.set(k, row);
  }
  const joined: Joined[] = [];
  const missing: PatchLabel[] = [];
  for (const [k, label] of labels) {
    const result = byKey.get(k);
    if (result) joined.push({ key: k, label, result });
    else missing.push(label);
  }
  return { joined, missing, orphans };
}

export const isMalformed = (verdict: string) => verdict !== "pass" && verdict !== "fail";

// pass is accept and fail is reject; any other verdict (malformed or missing) is coded as `malformedAs`.
export function codeOutcome(verdict: string | undefined, malformedAs: MalformedAs): Outcome {
  assertMalformedAs(malformedAs);
  if (verdict === "pass") return "accept";
  if (verdict === "fail") return "reject";
  return malformedAs;
}

export type Scored = { key: string; label: Label; reject: boolean; cost_usd: number | null };

function costOf(row: Row, key: string): number | null {
  const raw = row.cost_usd ?? "";
  if (raw === "") return null;
  const cost = Number(raw);
  if (!Number.isFinite(cost)) throw new Error(`results: ${key} has non-numeric cost_usd "${raw}"`);
  return cost;
}

export function scoreJoined(joined: Joined[], malformedAs: MalformedAs, verdictColumn = "verdict"): Scored[] {
  return joined.map(({ key, label, result }) => ({
    key,
    label: label.label,
    reject: codeOutcome(result[verdictColumn], malformedAs) === "reject",
    cost_usd: costOf(result, key),
  }));
}
