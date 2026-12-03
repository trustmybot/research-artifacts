import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import { ARMS, armProfile } from "../conditions/arms.ts";
import { loadModelRegistry, MODELS_CONFIG_PATH, tokenCostUsd } from "../models.ts";
import { openClosedNetwork, type DockerCli } from "../network.ts";
import { claude } from "../providers/claude.ts";
import { codex } from "../providers/codex.ts";
import {
  CLI_CONFIG_PATH,
  cursor,
  cursorDenyRules,
  MAX_PROMPT_BYTES,
  summarizeCursorTranscript,
} from "../providers/cursor.ts";
import { gemini } from "../providers/gemini.ts";
import { egressTargets, PROVIDERS, type Provider } from "../providers/index.ts";
import { assertProviderRunsArm, promptSizeCheck, UsageError, type RunRecord } from "../run-review.ts";
import { DockerModel } from "../runners.ts";
import { PROXY_READY_LINE, PROXY_TARGETS_ENV } from "../smoke/allowlist-proxy.ts";
import { assertBatchModelsRunnable, planRuns, readSmokePatches, reuseRejection, type PlannedRun } from "../smoke/run-batch.ts";
import { extractVerdict } from "../transcript.ts";

const FIXTURES = join(import.meta.dirname, "fixtures");
const TRANSCRIPT = readFileSync(join(FIXTURES, "cursor-transcript.jsonl"), "utf8");
const ERROR = readFileSync(join(FIXTURES, "cursor-error.jsonl"), "utf8");
const DOCKERFILE = readFileSync(join(import.meta.dirname, "..", "docker", "Dockerfile"), "utf8");
const PRICED = "cursor-test";
const UNPRICED = "cursor-unpriced";
const IDS = { low: "vendor-model-low", high: "vendor-model-high" };
const PRICE = { input: 1.25, cached_input: 0.125, cache_write: 1.5, output: 10 };
const PROXY_URL = "http://cr-proxy:3128";
const BASH_TOOLS = "Read,Bash,Write";

function tempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function cursorConfig(extra: Array<Record<string, unknown>> = []): string {
  const config = JSON.parse(readFileSync(MODELS_CONFIG_PATH, "utf8"));
  config.models.push(
    { id: PRICED, provider: "cursor", short_name: "cur", efforts: ["low", "high"], provider_model_ids: IDS, usd_per_mtok: PRICE },
    { id: UNPRICED, provider: "cursor", short_name: "curu", efforts: ["low"], provider_model_ids: { low: "vendor-u" } },
    ...extra,
  );
  const path = join(tempDir("cursor-models-"), "models.json");
  writeFileSync(path, JSON.stringify(config));
  return path;
}

function cursorArgv(effort: string, tools = BASH_TOOLS): string[] {
  return cursor.reviewArgv({ model: PRICED, effort, budgetUsd: "4", tools, providerModelIds: IDS });
}

function configOf(argv: string[]): Record<string, any> {
  return JSON.parse(argv[argv.indexOf(CLI_CONFIG_PATH) + 1]);
}

describe("SC1: cursor review argv, config and env", () => {
  const bashArms = ARMS.filter((arm) => armProfile(arm).tools.split(",").includes("Bash"));
  const shellessArms = ARMS.filter((arm) => !bashArms.includes(arm));

  test("the shipped arms include both kinds, so both branches are exercised", () => {
    assert.ok(bashArms.length > 0 && shellessArms.length > 0);
  });

  test("the CLI runs in print mode with stream-json, the effort's Cursor model id and the workspace", () => {
    const argv = cursorArgv("high");
    assert.deepEqual(argv.slice(0, 2), ["sh", "-c"]);
    assert.deepEqual(argv.slice(3, 5), ["sh", CLI_CONFIG_PATH]);
    assert.deepEqual(argv.slice(6), [
      "agent", "--output-format", "stream-json", "--model", IDS.high, "--force", "--trust", "--workspace", "/testbed",
    ]);
    assert.equal(cursorArgv("low")[argv.indexOf("--model") + 1], IDS.low);
  });

  test("the config forces HTTP/1 and denies web fetch, MCP and, without Write or Edit, every write", () => {
    for (const arm of bashArms) {
      const tools = armProfile(arm).tools;
      const writes = tools.split(",").some((tool) => tool === "Write" || tool === "Edit");
      assert.deepEqual(configOf(cursorArgv("low", tools)), {
        network: { useHttp1ForAgent: true },
        permissions: { deny: writes ? ["WebFetch(*)", "Mcp(*:*)"] : ["WebFetch(*)", "Mcp(*:*)", "Write(**)"] },
      });
    }
    assert.deepEqual(cursorDenyRules("Read,Bash,Edit"), ["WebFetch(*)", "Mcp(*:*)"]);
    assert.deepEqual(cursorDenyRules("Read,Bash,Grep,Glob"), ["WebFetch(*)", "Mcp(*:*)", "Write(**)"]);
  });

  test("the call writes the config, then passes the stdin prompt to -p ahead of the other flags", () => {
    const dir = tempDir("cursor-call-");
    const path = join(dir, "cli-config.json");
    const echo = join(dir, "echo-args");
    writeFileSync(echo, '#!/bin/sh\nfor arg in "$@"; do printf "%s\\0" "$arg"; done\n');
    chmodSync(echo, 0o755);
    const argv = cursorArgv("high");
    const shellArgv = [...argv.slice(0, 4), path, argv[5], echo, ...argv.slice(7)];
    const prompt = "Review the patch.\nIt says \"$HOME\" and `id`.";
    const run = spawnSync(shellArgv[0], shellArgv.slice(1), { input: prompt, encoding: "utf8", timeout: 10_000 });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(run.stdout.split("\0").slice(0, -1), ["-p", prompt, ...argv.slice(7)]);
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), configOf(argv));
  });

  test("an arm without Bash is refused before any run", () => {
    for (const arm of shellessArms) {
      const tools = armProfile(arm).tools;
      assert.throws(() => cursorArgv("low", tools), /cursor has no per-tool allowlist.*include Bash/);
      assert.throws(() => assertProviderRunsArm(cursor, arm), (error) => error instanceof UsageError && /--arm/.test(error.message));
    }
    const registry = loadModelRegistry(cursorConfig());
    assert.throws(() => assertBatchModelsRunnable([{ model: PRICED, effort: null }], [shellessArms[0]], registry), /--arm/);
    assert.doesNotThrow(() => assertBatchModelsRunnable([{ model: PRICED, effort: null }], [bashArms[0]], registry));
  });

  test("an effort with no provider_model_ids entry fails closed", () => {
    const invocation = { model: PRICED, effort: "medium", budgetUsd: "4", tools: BASH_TOOLS };
    assert.throws(() => cursor.reviewArgv({ ...invocation, providerModelIds: IDS }), /provider_model_ids\.medium/);
    assert.throws(() => cursor.reviewArgv(invocation), /provider_model_ids\.medium/);
    assert.throws(() => cursor.reviewArgv({ ...invocation, effort: "constructor", providerModelIds: IDS }), /provider_model_ids/);
  });

  test("models.json maps efforts to provider ids and rejects ids for unlisted efforts", () => {
    const registry = loadModelRegistry(cursorConfig());
    assert.deepEqual(registry.providerModelIdsOf(PRICED), IDS);
    assert.equal(registry.providerModelIdsOf("claude-opus-5-5"), null);
    for (const ids of [{ medium: "x" }, { low: "" }, ["x"], "x"]) {
      const path = cursorConfig([{ id: "bad", provider: "cursor", short_name: "bad", efforts: ["low"], provider_model_ids: ids }]);
      assert.throws(() => loadModelRegistry(path), /provider_model_ids/);
    }
  });

  test("the effort is read back from the recorded Cursor model id", () => {
    assert.equal(cursor.commandEffort(cursorArgv("high"), IDS), "high");
    assert.equal(cursor.commandEffort(cursorArgv("low"), IDS), "low");
    assert.equal(cursor.commandEffort(cursorArgv("low")), null);
    assert.equal(cursor.commandEffort(["agent", "--model", "other"], IDS), null);
    assert.equal(cursor.commandEffort(["agent", "--model", "same"], { low: "same", high: "same" }), null);
  });

  test("cursor is a registered provider with its key, hosts, config dir, proxy switch and pinned CLI", () => {
    assert.equal(PROVIDERS.cursor, cursor);
    assert.deepEqual(
      [cursor.apiKeyEnv, cursor.cliVersion, cursor.reportsCostUsd, cursor.effortEnv],
      ["CURSOR_API_KEY", "2026.11.22-e9042b2", false, undefined],
    );
    assert.deepEqual(egressTargets([cursor]), ["api2.cursor.sh:443", "api5.cursor.sh:443"]);
    assert.deepEqual(cursor.runEnv, { CURSOR_CONFIG_DIR: "/cursor-home", NODE_USE_ENV_PROXY: "1" });
    assert.deepEqual(cursor.runFiles, [{ path: "/cursor-home" }]);
    assert.equal(CLI_CONFIG_PATH, "/cursor-home/cli-config.json");
    assert.deepEqual(cursor.versionArgv(), ["agent", "--version"]);
  });

  test("the model call gets the Cursor key and run env, and the proxy admits both Cursor hosts", async () => {
    const command = new DockerModel("cr-review", { HTTPS_PROXY: PROXY_URL }, undefined, [cursor]).command(["agent"], cursor.runEnv);
    const envs = command.flatMap((arg, index) => (command[index - 1] === "--env" ? [arg] : []));
    for (const expected of ["CURSOR_API_KEY", "CURSOR_CONFIG_DIR=/cursor-home", "NODE_USE_ENV_PROXY=1", `HTTPS_PROXY=${PROXY_URL}`]) {
      assert.ok(envs.includes(expected), expected);
    }
    const calls: string[][] = [];
    const docker: DockerCli = async (args) => {
      calls.push(args);
      return { code: 0, stdout: "", stderr: args[0] === "logs" ? `${PROXY_READY_LINE}\n` : "" };
    };
    const network = await openClosedNetwork(
      { name: "cr-cursor-net", outDir: tempDir("cursor-net-"), env: {}, providers: [claude, cursor] },
      { docker, followLogs: () => async () => {}, isAlive: () => true },
    );
    await network.close();
    const targets = `${PROXY_TARGETS_ENV}=api.anthropic.com:443,api2.cursor.sh:443,api5.cursor.sh:443`;
    assert.ok(calls.some((args) => args.includes(targets)), JSON.stringify(calls));
  });

  test("the reviewer image installs the pinned agent tarball after a sha256 check", () => {
    assert.ok(DOCKERFILE.includes("https://downloads.cursor.com/lab/2026.11.22-e9042b2/linux/x64/agent-cli-package.tar.gz"));
    assert.ok(
      DOCKERFILE.includes(
        'echo "7663b1c5d1b56e095ef8e23bef38d66df6cfd665c4873470214e0e411f0f97b3  /tmp/cursor-agent.tgz" | sha256sum -c -',
      ),
    );
    assert.ok(DOCKERFILE.includes("tar -xzf /tmp/cursor-agent.tgz -C /opt/cursor-agent --strip-components=1"));
    assert.ok(DOCKERFILE.includes("ln -s /opt/cursor-agent/cursor-agent /usr/local/bin/agent"));
  });

  test("a prompt too long for one argument fails before the run, and other providers take any size", () => {
    const fits = "x".repeat(MAX_PROMPT_BYTES);
    assert.equal(promptSizeCheck(fits, cursor)?.passed, true);
    const over = promptSizeCheck(`${fits}x`, cursor);
    assert.equal(over?.id, "prompt_size");
    assert.equal(over?.passed, false);
    assert.match(over?.detail ?? "", /one argument: 131072 bytes, limit 131071/);
    assert.equal(promptSizeCheck("é".repeat(70_000), cursor)?.passed, false);
    for (const provider of [claude, codex, gemini]) assert.equal(promptSizeCheck(`${fits}x`, provider), null);
  });
});

describe("SC2: cursor stream-json parser", () => {
  test("a successful result yields the verdict from the result text", () => {
    const summary = summarizeCursorTranscript(TRANSCRIPT, 0);
    const result = TRANSCRIPT.trim().split("\n").map((line) => JSON.parse(line)).at(-1);
    const verdict = extractVerdict(result.result);
    assert.ok(!("failure" in verdict));
    assert.deepEqual({ verdict: summary.verdict, feedback: summary.feedback, findings: summary.findings }, verdict);
    assert.equal(summary.stop_reason, "end_turn");
  });

  test("tool calls, shell commands, writes and timing come from the tool_call and result events", () => {
    const summary = summarizeCursorTranscript(TRANSCRIPT, 0);
    assert.deepEqual(
      {
        model: summary.model,
        turns: summary.turns,
        duration_ms: summary.duration_ms,
        tool_calls: summary.tool_calls,
        bash_commands: summary.bash_commands,
        bash_test_runs: summary.bash_test_runs,
        bash_failures: summary.bash_failures,
        test_files_written: summary.test_files_written,
        skill_failure: summary.skill_failure,
      },
      {
        model: null,
        turns: 1,
        duration_ms: 7300,
        tool_calls: 5,
        bash_commands: 2,
        bash_test_runs: 1,
        bash_failures: 1,
        test_files_written: 1,
        skill_failure: "skill_missing:no_invocation",
      },
    );
  });

  test("a call cut off after it started still counts, and a failed write is no test file", () => {
    const started = JSON.stringify({ type: "tool_call", subtype: "started", call_id: "c9", tool_call: { shellToolCall: { args: { command: "pytest" } } } });
    const deniedWrite = JSON.stringify({
      type: "tool_call",
      subtype: "completed",
      call_id: "c8",
      tool_call: { writeToolCall: { args: { path: "/testbed/tests/test_x.py" }, result: { error: { message: "denied" } } } },
    });
    const summary = summarizeCursorTranscript(`${deniedWrite}\n${started}\n`, 137, true);
    assert.deepEqual(
      [summary.tool_calls, summary.bash_commands, summary.bash_failures, summary.test_files_written],
      [2, 1, 1, 0],
    );
  });

  test("an is_error result is an error with no verdict", () => {
    const summary = summarizeCursorTranscript(ERROR, 1);
    assert.deepEqual(
      [summary.stop_reason, summary.verdict, summary.feedback, summary.findings, summary.duration_ms],
      ["verdict_absent:is_error", null, null, null, 400],
    );
  });

  test("a stream cut off before the result records a timeout or the exit code", () => {
    const partial = TRANSCRIPT.split("\n").filter((line) => !line.includes('"type":"result"')).join("\n");
    assert.equal(summarizeCursorTranscript(partial, 137, true).stop_reason, "verdict_absent:timeout");
    assert.equal(summarizeCursorTranscript(partial, 1).stop_reason, "verdict_absent:no_result_event:exit_1");
    assert.equal(summarizeCursorTranscript("", 2).stop_reason, "verdict_absent:no_result_event:exit_2");
    assert.equal(summarizeCursorTranscript(partial, 1).turns, null);
  });

  test("a result without text falls back to the assistant text after the last tool call", () => {
    const withoutText = TRANSCRIPT.replace(/"result":"[^"\\]*(?:\\.[^"\\]*)*",/, "");
    assert.equal(JSON.parse(withoutText.trim().split("\n").at(-1) ?? "").result, undefined);
    assert.equal(summarizeCursorTranscript(withoutText, 0).stop_reason, "end_turn");
    const plain = JSON.stringify({ type: "result", is_error: false, result: "Looks fine." });
    assert.equal(summarizeCursorTranscript(plain, 0).stop_reason, "verdict_missing:no_toon_block");
  });
});

describe("SC3: cursor usage tokens and token-priced cost", () => {
  test("the result's usage fills the token fields, reasoning kept apart", () => {
    const summary = summarizeCursorTranscript(TRANSCRIPT, 0);
    assert.deepEqual(
      [summary.input_tokens, summary.output_tokens, summary.cache_read_tokens, summary.cache_write_tokens, summary.thinking_tokens, summary.cost_usd],
      [4000, 950, 8000, 1200, 600, null],
    );
  });

  test("a result with no usage gives null tokens and cost, not zeros", () => {
    const registry = loadModelRegistry(cursorConfig());
    for (const summary of [summarizeCursorTranscript(ERROR, 1), summarizeCursorTranscript("", 1)]) {
      assert.deepEqual(
        [summary.input_tokens, summary.output_tokens, summary.cache_read_tokens, summary.cache_write_tokens, summary.thinking_tokens],
        [null, null, null, null, null],
      );
      assert.equal(registry.costUsd(PRICED, summary), null);
    }
  });

  test("a priced Cursor model costs input, cache read, cache write and output at their own rates, reasoning not added", () => {
    const registry = loadModelRegistry(cursorConfig());
    const summary = summarizeCursorTranscript(TRANSCRIPT, 0);
    const expected = (4000 * PRICE.input + 8000 * PRICE.cached_input + 1200 * PRICE.cache_write + 950 * PRICE.output) / 1_000_000;
    assert.ok(Math.abs((registry.costUsd(PRICED, summary) ?? Number.NaN) - expected) < 1e-12);
    assert.deepEqual(registry.priceOf(PRICED), { input: 1.25, cachedInput: 0.125, cacheWrite: 1.5, output: 10 });
    assert.equal(registry.costUsd(UNPRICED, summary), null);
  });

  test("a price without cache_write charges only runs that wrote no cache", () => {
    const price = { input: 1, cachedInput: 1, output: 1 };
    const usage = { input_tokens: 1, cache_read_tokens: 1, cache_write_tokens: 0, output_tokens: 1 };
    assert.equal(tokenCostUsd(price, usage), 3 / 1_000_000);
    assert.equal(tokenCostUsd(price, { ...usage, cache_write_tokens: 5 }), null);
    assert.equal(tokenCostUsd(price, { ...usage, cache_write_tokens: null }), null);
    assert.throws(
      () => loadModelRegistry(cursorConfig([{ id: "neg", provider: "cursor", short_name: "neg", efforts: ["low"], usd_per_mtok: { ...PRICE, cache_write: -1 } }])),
      /cache_write/,
    );
  });

  test("the batch refuses an unpriced Cursor model and accepts a priced one", () => {
    const registry = loadModelRegistry(cursorConfig());
    assert.equal(registry.isMetered(UNPRICED), false);
    assert.throws(
      () => assertBatchModelsRunnable([{ model: UNPRICED, effort: null }], null, registry),
      (error) => error instanceof UsageError && error.message.includes(UNPRICED) && /usd_per_mtok/.test(error.message),
    );
    assert.doesNotThrow(() => assertBatchModelsRunnable([{ model: PRICED, effort: null }], null, registry));
  });
});

describe("SC4: reuse checks read the effort from the provider's command", () => {
  const registry = loadModelRegistry(cursorConfig());
  const base = planRuns(readSmokePatches(), 7)[0];

  function vendorRun(model: string): PlannedRun {
    return { ...base, model, effort: "high" };
  }

  function record(run: PlannedRun, provider: Provider, argv: string[], overrides: Partial<RunRecord> = {}): RunRecord {
    const summary = provider === cursor ? summarizeCursorTranscript(TRANSCRIPT, 0) : null;
    return {
      mode: "real",
      instance_id: run.patch.instance_id,
      agent_id: run.patch.agent_id,
      patch_sha256: run.patch.patch_sha256,
      prompt_sha256: null,
      environment_sha256: null,
      effort: run.effort,
      arm: run.arm,
      authors_note: null,
      budget_usd: 4,
      model: run.model,
      model_usage_models: null,
      cli_version: provider.cliVersion,
      image_digest: run.patch.image_digest,
      platform: "linux/amd64",
      verdict: "fail",
      feedback: "r",
      findings: [{ location: "a.py:1", problem: "p" }],
      stop_reason: "end_turn",
      turns: 1,
      input_tokens: summary?.input_tokens ?? 1,
      output_tokens: summary?.output_tokens ?? 1,
      thinking_tokens: null,
      cache_read_tokens: summary?.cache_read_tokens ?? 0,
      cache_write_tokens: summary?.cache_write_tokens ?? 0,
      cost_usd: summary === null ? 0.5 : registry.costUsd(run.model, summary),
      wall_ms: 1,
      tool_calls: 0,
      effective_effort: null,
      thinking_blocks: 0,
      thinking_chars: 0,
      test_files_written: 0,
      bash_commands: 0,
      bash_test_runs: 0,
      bash_inline_code_runs: 0,
      bash_test_files_written: 0,
      bash_failures: 0,
      transcript_path: "/x",
      command: new DockerModel("c", { HTTPS_PROXY: PROXY_URL }, undefined, [provider]).command(argv, provider.runEnv),
      preflight: null,
      label_stratum: run.patch.label_stratum,
      run_order: run.runOrder,
      seed: 7,
      ...overrides,
    };
  }

  test("a priced Cursor record at its effort's model id is reusable; another id is an effort mismatch", () => {
    const run = vendorRun(PRICED);
    const tools = armProfile(run.arm).tools;
    const argvAt = (effort: string): string[] =>
      cursor.reviewArgv({ model: PRICED, effort, budgetUsd: "4", tools, providerModelIds: IDS });
    assert.equal(reuseRejection(run, record(run, cursor, argvAt("high")), run.patch, { seed: 7 }, registry), null);
    assert.equal(reuseRejection(run, record(run, cursor, argvAt("low")), run.patch, { seed: 7 }, registry), "effort_mismatch");
    assert.equal(
      reuseRejection(run, record(run, cursor, argvAt("high"), { cost_usd: null }), run.patch, { seed: 7 }, registry),
      "cost_null",
    );
  });

  test("a limit-hit record whose command lacks the effort flag fails the effort check", () => {
    const run = { ...base, effort: "high" };
    const limitHit = { stop_reason: "verdict_absent:timeout", verdict: null, feedback: null, findings: null } as const;
    const argv = claude.reviewArgv({ model: run.model, effort: "high", budgetUsd: "4", tools: armProfile(run.arm).tools });
    const withEffort = record(run, claude, argv, limitHit);
    assert.equal(reuseRejection(run, withEffort, run.patch, { seed: 7 }), null);
    const flagless = withEffort.command?.filter((arg, index, all) => arg !== "--effort" && all[index - 1] !== "--effort");
    assert.equal(claude.commandEffort(flagless ?? []), null);
    assert.equal(reuseRejection(run, { ...withEffort, command: flagless ?? [] }, run.patch, { seed: 7 }), "effort_mismatch");
    assert.equal(reuseRejection(run, { ...withEffort, command: null }, run.patch, { seed: 7 }), null);
    const answered = record(run, claude, argv, { command: flagless ?? [] });
    assert.equal(reuseRejection(run, answered, run.patch, { seed: 7 }), "effort_mismatch");
  });
});
