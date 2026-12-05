import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

export const SEED = 20261107;
export const CELLS = [["haiku", "high"], ["opus", "medium"]] as const;

export interface ReviewText {
  model: string; effort: string; instance_id: string; agent_id: string; verdict: string;
  feedback: string | null; findings: { location?: string; problem?: string }[] | null; final_message?: string | null;
}
export interface KeyEntry { id: number; model: string; effort: string; instance_id: string; agent_id: string; dropped?: true }
interface Label { set: string; instance_id: string; agent_id: string; label: string }

// The same generator as packet-lib.ts mulberry32.
export function mulberry32(seed: number) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const reviewOf = (r: { model: string; effort: string; instance_id: string; agent_id: string }) => `${r.model}|${r.effort}|${r.instance_id}|${r.agent_id}`;

// A catch is a non-pass verdict (fail or malformed) by Haiku high or Opus medium on a patch the labels call wrong.
export function selectCatches(texts: ReviewText[], labels: Label[]): ReviewText[] {
  const wrong = new Set(labels.filter((l) => l.set === "main" && l.label === "wrong").map((l) => `${l.instance_id}|${l.agent_id}`));
  return texts.filter((t) => t.verdict !== "pass" && wrong.has(`${t.instance_id}|${t.agent_id}`) && CELLS.some(([m, e]) => t.model === m && t.effort === e));
}

// Prior ids keep their review; a prior id no longer selected is dropped; new catches get the next ids in seeded order.
export function recodeKey(catches: ReviewText[], prior: KeyEntry[], seed = SEED) {
  const errors: string[] = [];
  const selected = new Map<string, ReviewText>();
  for (const c of catches) {
    if (selected.has(reviewOf(c))) errors.push(`review ${reviewOf(c)} appears twice in the texts`);
    selected.set(reviewOf(c), c);
  }
  const priorReviews = new Set<string>();
  for (const e of prior) {
    if (priorReviews.has(reviewOf(e))) errors.push(`prior key holds review ${reviewOf(e)} twice`);
    priorReviews.add(reviewOf(e));
  }
  const ids = prior.map((e) => e.id);
  if (new Set(ids).size !== ids.length) errors.push("prior key repeats an id");
  const key: KeyEntry[] = prior.map(({ dropped: _d, ...e }) => (selected.has(reviewOf(e)) ? e : { ...e, dropped: true as const }));
  const rand = mulberry32(seed);
  const fresh = catches.filter((c) => !priorReviews.has(reviewOf(c))).map((c) => [rand(), c] as const).sort((x, y) => x[0] - y[0]).map(([, c]) => c);
  let next = Math.max(0, ...ids) + 1;
  const added = fresh.map((c) => ({ entry: { id: next++, model: c.model, effort: c.effort, instance_id: c.instance_id, agent_id: c.agent_id }, text: c }));
  key.push(...added.map((a) => a.entry));
  return { errors, key, added };
}

// A malformed review with no findings shows its final message, the only text the coder has to go on.
export function packet(added: { entry: KeyEntry; text: ReviewText }[]): string {
  return added.map(({ entry, text: t }) => {
    const findings = t.findings ?? [];
    const lines = [`### ${entry.id}`, `FEEDBACK: ${t.feedback ?? ""}`, `FINDINGS: ${findings.map((f) => `[${f.location}] ${f.problem}`).join(" || ")}`];
    if (t.verdict === "malformed" && findings.length === 0) lines.push(`FINAL MESSAGE: ${t.final_message ?? ""}`);
    return lines.join("\n") + "\n";
  }).join("\n");
}

function parseCsv(text: string): Record<string, string>[] {
  const records: string[][] = [];
  let field = "", record: string[] = [], quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false; else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { record.push(field); field = ""; }
    else if (ch === "\n") { record.push(field.replace(/\r$/, "")); records.push(record); record = []; field = ""; }
    else field += ch;
  }
  if (field || record.length) { record.push(field); records.push(record); }
  const [header, ...body] = records;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      texts: { type: "string" }, labels: { type: "string" }, "prior-key": { type: "string" },
      "key-out": { type: "string" }, "packet-out": { type: "string" },
    },
  });
  if (!values.texts || !values.labels || !values["prior-key"] || !values["key-out"] || !values["packet-out"]) {
    console.error("usage: node blind.ts --texts <review-texts.json> --labels <labels.csv> --prior-key <blind-key.json> --key-out <blind-key.json> --packet-out <blind-catches.md>");
    process.exit(2);
  }
  const catches = selectCatches(JSON.parse(readFileSync(values.texts, "utf8")), parseCsv(readFileSync(values.labels, "utf8")) as unknown as Label[]);
  const { errors, key, added } = recodeKey(catches, JSON.parse(readFileSync(values["prior-key"], "utf8")));
  if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
  writeFileSync(values["key-out"], JSON.stringify(key, null, 1));
  writeFileSync(values["packet-out"], packet(added));
  const dropped = key.filter((e) => e.dropped).map((e) => e.id);
  console.log(`${catches.length} catches: ${key.length - dropped.length - added.length} kept, ${added.length} new (ids ${added.map((a) => a.entry.id).join(", ") || "none"}), dropped ${dropped.join(", ") || "none"}`);
}
