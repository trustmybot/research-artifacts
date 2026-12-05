import { readCsv, type Row } from "../../analysis/lib.ts";
import { ARMS, MODELS } from "../../analysis/svg.ts";
import { patchKey } from "./packet-lib.ts";

export interface ScopedItem { pass: string; item: string; model: string; effort: string; instance_id: string; agent_id: string; label: string; rule: string; is_decoy: boolean }

export function mainLabels(labelsCsv: Row[]): Map<string, Row> {
  const out = new Map<string, Row>();
  for (const r of labelsCsv.filter((x) => x.set === "main")) {
    const key = patchKey(r.instance_id, r.agent_id);
    if (out.has(key)) throw new Error(`labels.csv has two main rows for ${key}`);
    out.set(key, r);
  }
  return out;
}

export const readMainLabels = (path: string) => mainLabels(readCsv(path));

// Every code must carry the label and rule of --labels, and sit in the pass that label puts its review in.
export function labelErrors(records: ScopedItem[], labels: Map<string, Row>): string[] {
  const errors: string[] = [];
  for (const r of records) {
    const where = `${r.pass} ${r.item} (${r.instance_id} ${r.agent_id})`;
    const row = labels.get(patchKey(r.instance_id, r.agent_id));
    if (!row) { errors.push(`${where}: no main row in labels.csv`); continue; }
    if (r.label !== row.label) errors.push(`${where}: label ${r.label} differs from labels.csv ${row.label}`);
    if (r.rule !== row.rule) errors.push(`${where}: rule ${r.rule} differs from labels.csv ${row.rule}`);
    const want = r.pass === "M" || r.pass === "A" ? "wrong" : r.pass === "C" ? (r.is_decoy ? "wrong" : "correct") : null;
    if (want && row.label !== want) errors.push(`${where}: a pass ${r.pass}${r.pass === "C" ? (r.is_decoy ? " decoy" : " false alarm") : ""} item on a ${row.label} patch`);
  }
  return errors;
}

// Every model and effort cell must code every wrong patch of --labels once, as a rejection (pass M) or an acceptance (pass A).
export function coverageErrors(records: ScopedItem[], labels: Map<string, Row>): string[] {
  const errors: string[] = [];
  const wrong = [...labels].filter(([, r]) => r.label === "wrong").map(([k]) => k).sort();
  for (const [model] of MODELS) for (const effort of ARMS) {
    const seen = new Map<string, number>();
    for (const r of records) {
      if ((r.pass !== "M" && r.pass !== "A") || r.model !== model || r.effort !== effort) continue;
      const key = patchKey(r.instance_id, r.agent_id);
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    const missing = wrong.filter((k) => !seen.has(k));
    const twice = [...seen].filter(([, n]) => n > 1).map(([k]) => k);
    if (missing.length) errors.push(`${model}.${effort} has no pass M or A item for ${missing.join(", ")}`);
    if (twice.length) errors.push(`${model}.${effort} codes ${twice.join(", ")} more than once in passes M and A`);
  }
  return errors;
}
