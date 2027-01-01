import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { parseCsv } from "../../../../harness/analysis/data.ts";
import { COLUMNS, csvField } from "../../../../harness/results-csv.ts";

export const RUNG_BATCHES = {
  read_only: [
    "20261108t125257z-60df929-arms-a-models-opusm-haikuh",
    "20261108t221921z-a79ac29-arms-a-models-sonneth-s0of3",
    "20261108t201451z-a79ac29-arms-a-models-sonneth-s1of3",
    "20261108t210958z-a79ac29-arms-a-models-sonneth-s2of3",
  ],
  tests: [
    "20261108t063950z-e10b57a-arms-b-models-opusm-s0of3",
    "20261108t072232z-e10b57a-arms-b-models-opusm-s1of3",
    "20261108t072253z-e10b57a-arms-b-models-opusm-s2of3",
    "20261108t072329z-e10b57a-arms-b-models-haikuh-s0of3",
    "20261108t072404z-e10b57a-arms-b-models-haikuh-s1of3",
    "20261108t072428z-e10b57a-arms-b-models-haikuh-s2of3",
    "20261108t195407z-a79ac29-arms-b-models-sonneth-s0of3",
    "20261108t195431z-a79ac29-arms-b-models-sonneth-s1of3",
    "20261108t200632z-a79ac29-arms-b-models-sonneth-s2of3",
  ],
} as const;

export const BASELINE_RUNG = "tests_spec";
export const BASELINE_OPUS_EFFORT = "medium";
export const BASELINE_OTHER_EFFORT = "high";
export const SONNET_HAIKU_SHARDS = [
  "20261105t180558z-fa7afee-models-sonnet-haiku-s0of5",
  "20261105t180620z-fa7afee-models-sonnet-haiku-s1of5",
  "20261105t180639z-fa7afee-models-sonnet-haiku-s2of5",
  "20261105t180700z-fa7afee-models-sonnet-haiku-s3of5",
  "20261105t180720z-fa7afee-models-sonnet-haiku-s4of5",
];
// Fills only the runs the gate-stopped s4 shard above never reached.
export const SONNET_HAIKU_S4_RESUME = "20261105t192400z-fa7afee-models-sonnet-haiku-s4of5";

// Zones come from the launch logs: no run output records one, and the 11-08 rung batches' zone was not logged.
const READ_ONLY_ZONE = "us-east1-b";
const TESTS_ZONE = "us-central1-a";
export const UNRECORDED_ZONE = "unrecorded";
export const NEW_BATCHES = [
  { part: "swap_in", rung: "read_only", vm_zone: READ_ONLY_ZONE, batch: "20261127t063036z-f4443bd-models-opusm-sonneth-haikuh" },
  { part: "flip_rate", rung: "read_only", vm_zone: READ_ONLY_ZONE, batch: "20261126t222027z-f4443bd-models-opusm-sonneth-s0of2" },
  { part: "flip_rate", rung: "read_only", vm_zone: READ_ONLY_ZONE, batch: "20261126t232310z-f4443bd-models-opusm-sonneth-s1of2" },
  { part: "flip_rate", rung: "read_only", vm_zone: READ_ONLY_ZONE, batch: "20261127t002235z-f4443bd-models-haikuh-s0of3" },
  { part: "flip_rate", rung: "read_only", vm_zone: READ_ONLY_ZONE, batch: "20261127t025713z-f4443bd-models-haikuh-s1of3" },
  { part: "flip_rate", rung: "read_only", vm_zone: READ_ONLY_ZONE, batch: "20261127t030702z-f4443bd-models-haikuh-s2of3" },
  // Supersedes 20261126t215300z-785d186-models-opusm-sonneth-haikuh, a budget stop after 1 of 9 runs.
  { part: "swap_in", rung: "tests", vm_zone: TESTS_ZONE, batch: "20261127t060324z-f4443bd-models-opusm-sonneth-haikuh" },
  { part: "flip_rate", rung: "tests", vm_zone: TESTS_ZONE, batch: "20261126t221411z-785d186-models-opusm-sonneth-s0of2" },
  { part: "flip_rate", rung: "tests", vm_zone: TESTS_ZONE, batch: "20261126t221258z-785d186-models-opusm-sonneth-s1of2" },
  { part: "flip_rate", rung: "tests", vm_zone: TESTS_ZONE, batch: "20261126t232426z-f4443bd-models-haikuh-s0of3" },
  { part: "flip_rate", rung: "tests", vm_zone: TESTS_ZONE, batch: "20261126t234019z-f4443bd-models-haikuh-s1of3" },
  { part: "flip_rate", rung: "tests", vm_zone: TESTS_ZONE, batch: "20261127t024404z-f4443bd-models-haikuh-s2of3" },
] as const;
// The Opus and Sonnet flip-rate runs are each patch's second review and carry no -r<n> suffix.
const FLIP_RATE_UNSUFFIXED_REPEAT = 2;

const CR_EFFORT_RESULTS = new URL("../../../cr-effort/claude/5.5/data/results.csv", import.meta.url);

export const BEHAVIOUR = ["suite_runs", "suite_fail_runs", "adhoc_runs", "adhoc_fail_runs", "differential_runs", "test_writes", "first_fail_from_suite"] as const;
export const HEADER = [...COLUMNS, "rung", "batch_run_id", "origin_run_id", "harness_commit", "verdict_cause", ...BEHAVIOUR] as const;
export const NEW_RUNS_HEADER = [...HEADER, "part", "repeat"] as const;
const BATCH_COLUMNS = ["batch_run_id", "rung", "models", "harness_commit", "cli_versions", "runs_in_batch", "runs_kept", "run_date", "part", "vm_zone"] as const;

type Json = Record<string, any>;
const readJson = (path: string): any => JSON.parse(readFileSync(path, "utf8"));
export const commitOf = (runId: string): string => runId.split("-")[1];
const runDate = (runId: string): string => `${runId.slice(0, 4)}-${runId.slice(4, 6)}-${runId.slice(6, 8)}`;
const crlf = (lines: string[]) => lines.join("\r\n") + "\r\n";

export function repeatOf(part: string, run: string): number {
  const suffix = /-r(\d+)$/.exec(run);
  if (suffix) return Number(suffix[1]);
  return part === "flip_rate" ? FLIP_RATE_UNSUFFIXED_REPEAT : 1;
}

// Ported from papers/cr-effort/claude/5.5/haiku-vs-opus/analysis/features.ts, which runs a CLI at import.
const SHELL_WRAPPER = String.raw`(?:\S*\/)?(?:ba|da|k|z)?sh(?:\s+-\S+)*\s+-\w*c\s+\\*["']?`;
const COMMAND_PREFIX = String.raw`(?:[A-Za-z_]\w*=\S*\s+|(?:env|time|exec|if|elif|while|until|do|then|else|!)\s+|timeout\s+(?:-\S+\s+)*\S+\s+|${SHELL_WRAPPER})*`;
const COMMAND_START = String.raw`(?:^|[;&|\n({\x60])\s*${COMMAND_PREFIX}`;
const COMMAND_END = String.raw`(?=\s|$|\\*["']|[;&|)}\x60])`;
const PYTHON = String.raw`(?:\S*\/)?python[\d.]*(?:\s+-W\s*\S+|\s+-(?![cm]\b)\S+)*`;
const RUNNER_SCRIPT = String.raw`(?:\S*\/)?(?:runtests\.py|manage\.py\s+test)`;
const RUNNER_MODULE = String.raw`-m\s+(?:unittest|pytest|tox|nose2?)`;
const RUNNER_BINARY = String.raw`(?:\S*\/)?(?:pytest|py\.test|tox|nose2?|nosetests)`;
const TEST_RUNNER = new RegExp(
  `${COMMAND_START}(?:${PYTHON}\\s+(?:${RUNNER_SCRIPT}|${RUNNER_MODULE})|${RUNNER_SCRIPT}|${RUNNER_BINARY})${COMMAND_END}`,
);
const PYTHON_RUN = new RegExp(`${COMMAND_START}${PYTHON}(?:\\s+-c${COMMAND_END}|\\s*(?:-\\s*)?<<|\\s+[^\\s-][^\\s]*\\.py)`);
const PIPE_TO_PYTHON = /\|\s*(?:\S*\/)?python[\d.]*\b/;
const WRITES_TEST_FILE = /(^|\/)(tests?\/[^\s]*\.py|test_[^\s/]*\.py|[^\s/]*_test\.py)/;
const SUITE_FAIL = /^(FAIL|ERROR): \w|^FAILED \((failures|errors)=|^FAILED [\w/.]+::|=+ \d+ failed/m;
const SETUP_ERROR = /ModuleNotFoundError|ImportError|ImproperlyConfigured|AppRegistryNotReady|No such file or directory|command not found|SyntaxError|IndentationError|NameError: name '(?:django|settings|models)'/;
const ADHOC_FAIL = /Traceback \(most recent call last\)|\b[A-Z]\w*(?:Error|Exception)\b|AssertionError|\bFAIL(?:ED)?\b|\bBUG\b|\bMISMATCH\b|\bWRONG\b/;
const DIFFERENTIAL = /HEAD~|HEAD\^|git stash|git worktree|\/tmp\/base|\/tmp\/parent|\/tmp\/orig|git checkout [0-9a-f]{7,}|git show HEAD~|PARENT|BASE/;

export function transcriptEvents(path: string): Json[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .flatMap((l) => {
      try { return [JSON.parse(l)]; } catch { return []; }
    });
}

function resultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((c) => (typeof c?.text === "string" ? c.text : "")).join("\n");
  return "";
}

export function measure(events: Json[]): Record<(typeof BEHAVIOUR)[number], number | ""> {
  const uses = new Map<string, { name: string; input: Json; order: number }>();
  const results = new Map<string, string>();
  let order = 0;
  for (const e of events) {
    const content = e?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const b of content) {
      if (e.type === "assistant" && b.type === "tool_use" && !uses.has(b.id)) uses.set(b.id, { name: b.name, input: b.input ?? {}, order: order++ });
      if (e.type === "user" && b.type === "tool_result") results.set(b.tool_use_id, resultText(b.content));
    }
  }
  let suiteRuns = 0, suiteFailRuns = 0, adhocRuns = 0, adhocFailRuns = 0, diffRuns = 0, testWrites = 0;
  let firstFail: number | null = null;
  let suiteFailFirst = false;
  for (const [id, u] of uses) {
    if (u.name === "Write") {
      if (WRITES_TEST_FILE.test(String(u.input.file_path ?? ""))) testWrites++;
      continue;
    }
    if (u.name !== "Bash") continue;
    const cmd = String(u.input.command ?? "");
    const out = results.get(id) ?? "";
    if (WRITES_TEST_FILE.test(cmd) && /(cat|tee|>)/.test(cmd) && /<</.test(cmd)) testWrites++;
    const suite = TEST_RUNNER.test(cmd);
    const adhoc = !suite && (PYTHON_RUN.test(cmd) || PIPE_TO_PYTHON.test(cmd));
    if (DIFFERENTIAL.test(cmd) && (suite || adhoc)) diffRuns++;
    if (suite) {
      suiteRuns++;
      if (SUITE_FAIL.test(out)) {
        suiteFailRuns++;
        if (firstFail === null) { firstFail = u.order; suiteFailFirst = true; }
      }
    }
    if (adhoc) {
      adhocRuns++;
      if (ADHOC_FAIL.test(out) && !SETUP_ERROR.test(out)) {
        adhocFailRuns++;
        if (firstFail === null) firstFail = u.order;
      }
    }
  }
  return {
    suite_runs: suiteRuns,
    suite_fail_runs: suiteFailRuns,
    adhoc_runs: adhocRuns,
    adhoc_fail_runs: adhocFailRuns,
    differential_runs: diffRuns,
    test_writes: testWrites,
    first_fail_from_suite: firstFail === null ? "" : suiteFailFirst ? 1 : 0,
  };
}

const isVerdict = (verdict: unknown) => verdict === "pass" || verdict === "fail";

export function verdictCause(verdict: unknown, stopReason: unknown, events: Json[]): string {
  if (isVerdict(verdict)) return "";
  const result = events.findLast((e) => e?.type === "result");
  if (result?.api_error_status != null) return `api_error_${result.api_error_status}`;
  if (stopReason != null && stopReason !== "") return String(stopReason);
  return "missing";
}

interface Source { rung: string; batch: string; run: string; }

export function build(vault: string) {
  const summaries = new Map<string, Json>();
  const summary = (batch: string): Json => {
    if (!summaries.has(batch)) summaries.set(batch, readJson(join(vault, batch, "summary.json")));
    return summaries.get(batch)!;
  };
  const origin = (batch: string, run: string): string => {
    for (let current = batch; ;) {
      const s = summary(current);
      const entry = (s.runs as Json[]).find((r) => r.run === run);
      if (!entry) throw new Error(`${run} missing from ${current}`);
      if (!entry.reused) return current;
      if (!s.resumed_from) throw new Error(`${current}/${run} is reused but ${current} has no resumed_from`);
      current = s.resumed_from;
    }
  };

  const batchRows = new Map<string, { rung: string; models: Set<string>; cli: Set<string>; kept: number }>();
  const reviewCells = ({ rung, batch, run }: Source, from = origin(batch, run)): Json => {
    const dir = join(vault, from, "runs", run);
    const record = readJson(join(dir, "run.json"));
    const events = transcriptEvents(join(dir, "transcript.jsonl"));
    const stat = batchRows.get(from) ?? { rung, models: new Set<string>(), cli: new Set<string>(), kept: 0 };
    if (stat.rung !== rung) throw new Error(`${from} feeds both ${stat.rung} and ${rung}`);
    stat.models.add(record.model);
    if (record.cli_version) stat.cli.add(record.cli_version);
    stat.kept++;
    batchRows.set(from, stat);
    return {
      ...record,
      run,
      verdict: isVerdict(record.verdict) ? record.verdict : null,
      rung,
      batch_run_id: batch,
      origin_run_id: from,
      harness_commit: commitOf(from),
      verdict_cause: verdictCause(record.verdict, record.stop_reason, events),
      ...measure(events),
    };
  };
  const line = (columns: readonly string[], cells: Json): string => columns.map((c) => csvField(cells[c])).join(",");
  const row = (source: Source, from?: string): string => line(HEADER, reviewCells(source, from));

  const results = [HEADER.join(",")];
  for (const [rung, batches] of Object.entries(RUNG_BATCHES)) {
    for (const batch of batches) for (const e of summary(batch).runs as Json[]) results.push(row({ rung, batch, run: e.run }));
  }

  const newRuns = [NEW_RUNS_HEADER.join(",")];
  for (const { part, rung, batch } of NEW_BATCHES) {
    for (const e of summary(batch).runs as Json[]) {
      newRuns.push(line(NEW_RUNS_HEADER, { ...reviewCells({ rung, batch, run: e.run }), part, repeat: repeatOf(part, e.run) }));
    }
  }
  const newBatch = new Map<string, (typeof NEW_BATCHES)[number]>(NEW_BATCHES.map((b) => [b.batch, b]));

  const baseline = [HEADER.join(",")];
  const opus = parseCsv(readFileSync(CR_EFFORT_RESULTS, "utf8"), "cr-effort results.csv")
    .filter((r) => r.study_part === "main" && r.effort === BASELINE_OPUS_EFFORT);
  for (const r of opus) baseline.push(row({ rung: BASELINE_RUNG, batch: r.batch_run_id, run: r.run }, r.origin_run_id));
  const taken = new Set<string>();
  const sonnetHaiku: Source[] = [];
  for (const batch of [...SONNET_HAIKU_SHARDS, SONNET_HAIKU_S4_RESUME]) {
    const shard = batch.slice(-5);
    for (const run of readdirSync(join(vault, batch, "runs")).sort()) {
      if (taken.has(`${shard}/${run}`)) continue;
      taken.add(`${shard}/${run}`);
      sonnetHaiku.push({ rung: BASELINE_RUNG, batch, run });
    }
  }
  for (const source of sonnetHaiku) {
    const effort = readJson(join(vault, source.batch, "runs", source.run, "run.json")).effort;
    if (effort === BASELINE_OTHER_EFFORT) baseline.push(row(source));
  }

  const batches = [BATCH_COLUMNS.join(",")];
  for (const id of [...batchRows.keys()].sort()) {
    const stat = batchRows.get(id)!;
    const ran = (summary(id).runs as Json[]).filter((r) => !r.reused).length;
    const cells: Json = {
      batch_run_id: id,
      rung: stat.rung,
      models: [...stat.models].sort().join(";"),
      harness_commit: commitOf(id),
      cli_versions: [...stat.cli].sort().join(";"),
      runs_in_batch: ran,
      runs_kept: stat.kept,
      run_date: runDate(id),
      part: newBatch.get(id)?.part ?? (stat.rung === BASELINE_RUNG ? "baseline" : "main"),
      vm_zone: newBatch.get(id)?.vm_zone ?? UNRECORDED_ZONE,
    };
    batches.push(line(BATCH_COLUMNS, cells));
  }
  return { results: crlf(results), baseline: crlf(baseline), batches: crlf(batches), newRuns: crlf(newRuns) };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { vault: { type: "string" }, out: { type: "string" } } });
  if (!values.vault || !values.out) {
    console.error("usage: node build-results.ts --vault <vault export dir> --out <data dir>");
    process.exit(2);
  }
  const { results, baseline, batches, newRuns } = build(values.vault);
  mkdirSync(values.out, { recursive: true });
  writeFileSync(join(values.out, "results.csv"), results);
  writeFileSync(join(values.out, "baseline.csv"), baseline);
  writeFileSync(join(values.out, "batches.csv"), batches);
  writeFileSync(join(values.out, "new-runs.csv"), newRuns);
}
