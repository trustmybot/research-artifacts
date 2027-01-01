import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { toCsv } from "./lib.ts";

export const PILOT_BATCH = "20261105t003935z-d52f6cc-arms-e1-e2b-e2g";
export const MAIN_BATCHES = [
  "20261105t033953z-d52f6cc-arms-e1-e2b-e2g-s0of4",
  "20261105t034012z-d52f6cc-arms-e1-e2b-e2g-s1of4",
  "20261105t034037z-d52f6cc-arms-e1-e2b-e2g-s2of4",
  "20261105t034057z-d52f6cc-arms-e1-e2b-e2g-s3of4",
  "20261105t073156z-d52f6cc-arms-e1-e2b-e2g-s3of4",
];
export const DRIFT_BATCHES = ["20261105t033849z-d52f6cc-arms-c-s0of2", "20261105t033906z-d52f6cc-arms-c-s1of2"];

export const COLUMNS = [
  "run", "instance_id", "agent_id", "label_stratum", "arm", "effort", "effective_effort", "model", "cli_version",
  "verdict", "stop_reason", "cost_usd", "wall_ms", "turns", "tool_calls", "bash_commands", "bash_test_runs",
  "bash_inline_code_runs", "bash_test_files_written", "bash_failures", "test_files_written", "input_tokens",
  "output_tokens", "thinking_tokens", "thinking_blocks", "thinking_chars", "cache_read_tokens", "cache_write_tokens",
  "findings_count", "authors_note_preflight", "run_order", "repeat_number", "seed", "vm_type", "platform",
  "patch_sha256", "prompt_sha256", "environment_sha256", "image_digest", "study_part", "label", "batch_run_id",
  "harness_commit",
] as const;

type Json = Record<string, any>;
const readJson = (path: string): any => JSON.parse(readFileSync(path, "utf8"));
const commitOf = (batch: string): string => batch.split("-")[1];

function runsOf(runsDir: string, batch: string): { run: string; record: Json }[] {
  const dir = join(runsDir, batch, "runs");
  return readdirSync(dir)
    .sort()
    .filter((run) => existsSync(join(dir, run, "run.json")))
    .map((run) => ({ run, record: readJson(join(dir, run, "run.json")) }));
}

export function build(runsDir: string) {
  const rows: Json[] = [];
  const ledger: Json[] = [];
  const seen = new Map<string, Json>();
  const add = (batch: string, part: string) => {
    for (const { run, record } of runsOf(runsDir, batch)) {
      const key = `${part}|${record.instance_id}|${record.agent_id}|${record.arm}`;
      const prior = seen.get(key);
      if (prior) {
        if (prior.verdict !== record.verdict || prior.cost_usd !== record.cost_usd) throw new Error(`reused run differs: ${key}`);
        continue;
      }
      seen.set(key, record);
      const note = (record.preflight?.checks as Json[] | undefined)?.find((c) => c.id === "authors_note");
      rows.push({
        ...record,
        run,
        findings_count: Array.isArray(record.findings) ? record.findings.length : "",
        authors_note_preflight: note ? `${note.passed ? "pass" : "fail"}: ${note.detail}` : "",
        study_part: part,
        label: record.label_stratum === "swe_abs_wrong" ? "wrong" : "correct",
        batch_run_id: batch,
        harness_commit: commitOf(batch),
      });
      ledger.push({ batch_run_id: batch, study_part: part, run, cost_usd: record.cost_usd ?? 0 });
    }
  };
  add(PILOT_BATCH, "pilot");
  for (const batch of MAIN_BATCHES) add(batch, "main");
  for (const batch of DRIFT_BATCHES) add(batch, "drift");
  return {
    results: toCsv([...COLUMNS], rows),
    ledger: toCsv(["batch_run_id", "study_part", "run", "cost_usd"], ledger),
  };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { runs: { type: "string" }, out: { type: "string" } } });
  if (!values.runs || !values.out) {
    console.error("usage: node build-results.ts --runs <runs dir> --out <data dir>");
    process.exit(2);
  }
  const { results, ledger } = build(values.runs);
  mkdirSync(values.out, { recursive: true });
  writeFileSync(join(values.out, "results.csv"), results);
  writeFileSync(join(values.out, "spend-ledger.csv"), ledger);
}
