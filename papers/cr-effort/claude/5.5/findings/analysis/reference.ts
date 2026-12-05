import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { readCsv, type Row } from "../../analysis/lib.ts";
import { FINDINGS, REPO, RUN } from "./packet-lib.ts";

// The settled golds of these sheets differ from their GROUND-TRUTH.md finding (issue #295), so the finding replaces them.
export const MISMATCHED_SHEETS = ["W07", "W14", "W16", "W49", "W52", "P12", "P19", "W32", "W36", "W60", "W28", "P24", "W10", "W30"];

const TABLE_HEADING = "## All 90 patches";
const COLUMNS = ["Sheet", "Instance", "Agent", "Label", "Rule", "Overlay", "Regression", "Opus 5.5 low / medium / high", "Failing SWE-ABS tests", "Finding", "Inefficiency"];

export interface Behaviour { id: string; statement: string; code_region: string | null; [field: string]: unknown }
export interface GoldEntry { behaviours: Behaviour[]; contested: string[]; dropped: string[]; changed: string[] }
export interface ReferenceEntry extends GoldEntry { source: "gold" | "ground-truth" }
export interface GroundTruthRow { sheet: string; instance_id: string; agent_id: string; finding: string }

// gold-behaviours.json keys a patch as <instance>.<agent>; instance ids hold no dot.
export const referenceKey = (instanceId: string, agentId: string) => `${instanceId}.${agentId}`;

const splitRow = (line: string) => line.trim().split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim());
const unwrapCode = (cell: string) => cell.match(/^`([^`]+)`$/)?.[1] ?? cell;

export function parseGroundTruth(markdown: string): GroundTruthRow[] {
  const lines = markdown.split("\n");
  const heading = lines.findIndex((l) => l.trim() === TABLE_HEADING);
  if (heading < 0) throw new Error(`no "${TABLE_HEADING}" heading`);
  const header = lines.findIndex((l, i) => i > heading && l.startsWith("|"));
  if (JSON.stringify(splitRow(lines[header] ?? "")) !== JSON.stringify(COLUMNS)) throw new Error(`the "${TABLE_HEADING}" table header is not ${COLUMNS.join(" | ")}`);
  const rows: GroundTruthRow[] = [];
  for (let i = header + 2; i < lines.length && lines[i].startsWith("|"); i++) {
    const cells = splitRow(lines[i]);
    if (cells.length !== COLUMNS.length) throw new Error(`line ${i + 1}: ${cells.length} cells, the header has ${COLUMNS.length}`);
    const cell = (name: string) => cells[COLUMNS.indexOf(name)];
    rows.push({ sheet: cell("Sheet"), instance_id: unwrapCode(cell("Instance")), agent_id: unwrapCode(cell("Agent")), finding: cell("Finding") });
  }
  return rows;
}

export function buildReference(labels: Row[], gold: Record<string, GoldEntry>, groundTruth: GroundTruthRow[], mismatched = MISMATCHED_SHEETS) {
  const errors: string[] = [];
  const bySheet = new Map(groundTruth.map((r) => [r.sheet, r]));
  const byKey = new Map(groundTruth.map((r) => [referenceKey(r.instance_id, r.agent_id), r]));
  for (const sheet of mismatched) if (!bySheet.has(sheet)) errors.push(`mismatched sheet ${sheet} is not in GROUND-TRUTH.md`);
  const mismatchedKeys = new Set(mismatched.flatMap((s) => (bySheet.has(s) ? [referenceKey(bySheet.get(s)!.instance_id, bySheet.get(s)!.agent_id)] : [])));
  const wrong = labels.filter((r) => r.set === "main" && r.label === "wrong").map((r) => referenceKey(r.instance_id, r.agent_id)).sort();
  for (const key of mismatchedKeys) if (!wrong.includes(key)) errors.push(`mismatched patch ${key} is not wrong in the labels`);
  const reference: Record<string, ReferenceEntry> = {};
  for (const key of wrong) {
    if (gold[key] && !mismatchedKeys.has(key)) {
      reference[key] = { source: "gold", ...gold[key] };
      continue;
    }
    const row = byKey.get(key);
    if (!row) { errors.push(`wrong patch ${key} has no GROUND-TRUTH.md row`); continue; }
    if (!row.finding) { errors.push(`wrong patch ${key} (${row.sheet}) has an empty Finding cell`); continue; }
    reference[key] = { source: "ground-truth", behaviours: [{ id: "G1", statement: row.finding, code_region: null }], contested: [], dropped: [], changed: [] };
  }
  const count = (source: ReferenceEntry["source"]) => Object.values(reference).filter((e) => e.source === source).length;
  return { errors, reference, counts: { wrong: wrong.length, gold: count("gold"), ground_truth: count("ground-truth") } };
}

// One line per behaviour, as the M and A prompts' {{gold_behaviours}} slot defines it; a finding has no code region.
export const goldLines = (entry: GoldEntry) =>
  entry.behaviours.map((b) => `${b.id}: ${b.statement}${b.code_region ? ` (code region: ${b.code_region})` : ""}`).join("\n");

export const serialize = (reference: Record<string, ReferenceEntry>) => JSON.stringify(reference, null, 1) + "\n";

export const DEFAULT_REFERENCE = join(FINDINGS, "data", "reference-behaviours.json");

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      labels: { type: "string", default: join(RUN, "data", "labels.csv") },
      "ground-truth": { type: "string", default: join(REPO, "GROUND-TRUTH.md") },
      gold: { type: "string", default: join(FINDINGS, "data", "gold-behaviours.json") },
      out: { type: "string", default: DEFAULT_REFERENCE },
      check: { type: "boolean", default: false },
    },
  });
  const built = buildReference(
    readCsv(values.labels!),
    JSON.parse(readFileSync(values.gold!, "utf8")),
    parseGroundTruth(readFileSync(values["ground-truth"]!, "utf8")),
  );
  if (built.errors.length) {
    console.error(built.errors.join("\n"));
    process.exit(1);
  }
  const text = serialize(built.reference);
  const c = built.counts;
  if (values.check) {
    let current = "";
    try { current = readFileSync(values.out!, "utf8"); } catch { /* a missing file is stale */ }
    if (current !== text) {
      console.error(`${values.out} is stale: rerun node findings/analysis/reference.ts`);
      process.exit(1);
    }
    console.log(`${values.out} is current: ${c.wrong} wrong patches, ${c.gold} gold, ${c.ground_truth} ground-truth`);
  } else {
    writeFileSync(values.out!, text);
    console.log(`${values.out}: ${c.wrong} wrong patches, ${c.gold} gold, ${c.ground_truth} ground-truth`);
  }
}
