import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import { ARMS, armProfile } from "../conditions/arms.ts";
import { apiKeySecret, API_KEY_SECRET, modelsProviders } from "../gcp/common.ts";
import { loadModelRegistry, MODELS_CONFIG_PATH } from "../models.ts";
import { openClosedNetwork, type DockerCli } from "../network.ts";
import { networkPreflight, proxyCheckId, applyAndPreflight } from "../preflight.ts";
import { claude } from "../providers/claude.ts";
import { codex } from "../providers/codex.ts";
import { gemini, GEMINI_TOOLS, geminiCoreTools, summarizeGeminiTranscript, SYSTEM_SETTINGS_PATH } from "../providers/gemini.ts";
import { PROVIDERS, type Provider } from "../providers/index.ts";
import { assertProviderRunsArm, UsageError, type RunRecord } from "../run-review.ts";
import { DockerModel, StubContainer, TESTBED_BIN } from "../runners.ts";
import { PROXY_READY_LINE } from "../smoke/allowlist-proxy.ts";
import { assertBatchModelsRunnable, planRuns, readSmokePatches, reuseRejection, type PlannedRun } from "../smoke/run-batch.ts";
import { extractVerdict } from "../transcript.ts";

const FIXTURES = join(import.meta.dirname, "fixtures");
const TRANSCRIPT = readFileSync(join(FIXTURES, "gemini-transcript.jsonl"), "utf8");
const ERROR = readFileSync(join(FIXTURES, "gemini-error.jsonl"), "utf8");
const DOCKERFILE = readFileSync(join(import.meta.dirname, "..", "docker", "Dockerfile"), "utf8");
const GEMINI_MODEL = "gemini-test";
const CODEX_MODEL = "gpt-test";
const PRICE = { input: 1, cached_input: 0.1, output: 4 };
const PROXY_URL = "http://cr-proxy:3128";
const CLAUDE_ARGV = claude.reviewArgv({ model: "claude-opus-5-5", effort: "high", budgetUsd: "4", tools: "Read,Bash,Write" });

function tempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function vendorConfig(): string {
  const config = JSON.parse(readFileSync(MODELS_CONFIG_PATH, "utf8"));
  config.models.push(
    { id: GEMINI_MODEL, provider: "gemini", short_name: "gem", efforts: ["low", "high"], usd_per_mtok: PRICE },
    { id: CODEX_MODEL, provider: "codex", short_name: "gpt", efforts: ["low", "high"], usd_per_mtok: PRICE },
  );
  const path = join(tempDir("gemini-models-"), "models.json");
  writeFileSync(path, JSON.stringify(config));
  return path;
}

function settingsOf(argv: string[]): Record<string, any> {
  return JSON.parse(argv[argv.indexOf(SYSTEM_SETTINGS_PATH) + 1]);
}

function envAssignments(command: string[]): string[] {
  return command.flatMap((arg, index) => (command[index - 1] === "--env" ? [arg] : []));
}

function stubDocker(): DockerCli {
  return async (args) => ({ code: 0, stdout: "", stderr: args[0] === "logs" ? `${PROXY_READY_LINE}\n` : "" });
}

describe("SC1: gemini review argv and settings", () => {
  const mappedArms = ARMS.filter((arm) => armProfile(arm).tools.split(",").every((tool) => Object.hasOwn(GEMINI_TOOLS, tool)));
  const unmappedArms = ARMS.filter((arm) => !mappedArms.includes(arm));

  test("the shipped arms include both kinds, so both branches are exercised", () => {
    assert.ok(mappedArms.length > 0 && unmappedArms.length > 0);
  });

  test("the CLI flags follow the settings file the call writes first", () => {
    const argv = gemini.reviewArgv({ model: GEMINI_MODEL, effort: "high", budgetUsd: "4", tools: "Read,Bash,Write" });
    assert.deepEqual(argv.slice(0, 2), ["sh", "-c"]);
    assert.deepEqual(argv.slice(3, 5), ["sh", SYSTEM_SETTINGS_PATH]);
    assert.deepEqual(argv.slice(6), [
      "gemini", "-p", "Follow the instructions above.", "-o", "stream-json", "-m", GEMINI_MODEL,
      "--approval-mode", "yolo", "--skip-trust",
    ]);
  });

  test("the settings carry the mapped tools, the effort as thinking level and every opt-out", () => {
    for (const arm of mappedArms) for (const effort of ["low", "high"]) {
      const tools = armProfile(arm).tools;
      const settings = settingsOf(gemini.reviewArgv({ model: GEMINI_MODEL, effort, budgetUsd: "4", tools }));
      assert.deepEqual(settings, {
        tools: { core: tools.split(",").map((tool) => GEMINI_TOOLS[tool]) },
        modelConfigs: {
          customOverrides: [
            {
              match: { model: GEMINI_MODEL },
              modelConfig: { generateContentConfig: { thinkingConfig: { thinkingLevel: effort.toUpperCase() } } },
            },
          ],
        },
        privacy: { usageStatisticsEnabled: false },
        general: { enableAutoUpdate: false, enableAutoUpdateNotification: false },
        mcpServers: {},
      });
    }
  });

  test("each Claude tool maps to its Gemini tool", () => {
    assert.deepEqual(geminiCoreTools("Read,LS,Glob,Grep,Bash,Write,Edit"), [
      "read_file", "list_directory", "glob", "grep_search", "run_shell_command", "write_file", "replace",
    ]);
  });

  test("an arm with an unmapped tool is refused before any run", () => {
    for (const arm of unmappedArms) {
      const tools = armProfile(arm).tools;
      assert.throws(() => gemini.reviewArgv({ model: GEMINI_MODEL, effort: "low", budgetUsd: "4", tools }), /gemini has no tool for/);
      assert.throws(() => assertProviderRunsArm(gemini, arm), (error) => error instanceof UsageError && /--arm/.test(error.message));
    }
    assert.throws(() => geminiCoreTools("Read,WebFetch"), /no tool for WebFetch/);
    const registry = loadModelRegistry(vendorConfig());
    assert.throws(() => assertBatchModelsRunnable([{ model: GEMINI_MODEL, effort: null }], [unmappedArms[0]], registry), /--arm/);
    assert.doesNotThrow(() => assertBatchModelsRunnable([{ model: GEMINI_MODEL, effort: null }], [mappedArms[0]], registry));
  });

  test("the call writes the settings file, then runs the CLI with the prompt still on stdin", () => {
    const dir = tempDir("gemini-settings-");
    const path = join(dir, "system-settings.json");
    const argv = gemini.reviewArgv({ model: GEMINI_MODEL, effort: "low", budgetUsd: "4", tools: "Read,Grep,Glob" });
    const shellArgv = [...argv.slice(0, 4), path, argv[5], "cat"];
    const run = spawnSync(shellArgv[0], shellArgv.slice(1), { input: "the prompt", encoding: "utf8", timeout: 10_000 });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout, "the prompt");
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), settingsOf(argv));
  });

  test("gemini is a registered provider with its own key, host, home and pinned CLI", () => {
    assert.equal(PROVIDERS.gemini, gemini);
    assert.deepEqual(
      [gemini.apiKeyEnv, gemini.egressHost, gemini.cliVersion, gemini.reportsCostUsd, gemini.effortEnv],
      ["GEMINI_API_KEY", "generativelanguage.googleapis.com", "0.71.1", false, undefined],
    );
    assert.deepEqual(gemini.runEnv, { GEMINI_CLI_HOME: "/gemini-home", GEMINI_CLI_SYSTEM_SETTINGS_PATH: SYSTEM_SETTINGS_PATH });
    assert.deepEqual(gemini.runFiles, [{ path: "/gemini-home" }]);
    assert.deepEqual(gemini.versionArgv(), ["gemini", "--version"]);
  });
});

describe("SC1: gemini stream-json parser", () => {
  test("a successful result yields the verdict from the assistant text after the last tool", () => {
    const summary = summarizeGeminiTranscript(TRANSCRIPT, 0);
    const events = TRANSCRIPT.trim().split("\n").map((line) => JSON.parse(line));
    const finalText = events.slice(-3, -1).map((event) => event.content).join("");
    const verdict = extractVerdict(finalText);
    assert.ok(!("failure" in verdict));
    assert.deepEqual({ verdict: summary.verdict, feedback: summary.feedback, findings: summary.findings }, verdict);
    assert.equal(summary.stop_reason, "end_turn");
  });

  test("tokens, tool calls and shell commands come from result.stats and the tool events", () => {
    const summary = summarizeGeminiTranscript(TRANSCRIPT, 0);
    assert.deepEqual(
      {
        model: summary.model,
        model_usage_models: summary.model_usage_models,
        turns: summary.turns,
        input_tokens: summary.input_tokens,
        cache_read_tokens: summary.cache_read_tokens,
        cache_write_tokens: summary.cache_write_tokens,
        output_tokens: summary.output_tokens,
        thinking_tokens: summary.thinking_tokens,
        cost_usd: summary.cost_usd,
        duration_ms: summary.duration_ms,
        tool_calls: summary.tool_calls,
        bash_commands: summary.bash_commands,
        bash_test_runs: summary.bash_test_runs,
        bash_failures: summary.bash_failures,
        test_files_written: summary.test_files_written,
        skill_failure: summary.skill_failure,
      },
      {
        model: GEMINI_MODEL,
        model_usage_models: [GEMINI_MODEL],
        turns: 1,
        input_tokens: 4000,
        cache_read_tokens: 8000,
        cache_write_tokens: 0,
        output_tokens: 950,
        thinking_tokens: 600,
        cost_usd: null,
        duration_ms: 6200,
        tool_calls: 4,
        bash_commands: 2,
        bash_test_runs: 1,
        bash_failures: 1,
        test_files_written: 1,
        skill_failure: "skill_missing:no_invocation",
      },
    );
  });

  test("an error result is an error with no verdict, even after a warning", () => {
    const summary = summarizeGeminiTranscript(ERROR, 41);
    assert.deepEqual(
      [summary.stop_reason, summary.verdict, summary.feedback, summary.findings],
      ["verdict_absent:is_error", null, null, null],
    );
    assert.ok(TRANSCRIPT.includes('"severity":"warning"'));
    assert.equal(summarizeGeminiTranscript(TRANSCRIPT, 0).stop_reason, "end_turn");
  });

  test("a stream cut off before the result records a timeout, an error event or the exit code", () => {
    const partial = TRANSCRIPT.split("\n").filter((line) => !line.includes('"type":"result"')).join("\n");
    assert.equal(summarizeGeminiTranscript(partial, 137, true).stop_reason, "verdict_absent:timeout");
    assert.equal(summarizeGeminiTranscript(partial, 1).stop_reason, "verdict_absent:no_result_event:exit_1");
    const fatal = `${partial}\n${JSON.stringify({ type: "error", severity: "error", message: "quota" })}`;
    assert.equal(summarizeGeminiTranscript(fatal, 1).stop_reason, "verdict_absent:is_error");
    assert.equal(summarizeGeminiTranscript(fatal, 137, true).stop_reason, "verdict_absent:timeout");
    assert.equal(summarizeGeminiTranscript("", 1).stop_reason, "verdict_absent:no_result_event:exit_1");
    assert.equal(summarizeGeminiTranscript(partial, 1).turns, null);
  });

  test("a final message without a verdict block is a verdict failure", () => {
    const plain = [
      JSON.stringify({ type: "message", role: "assistant", content: "Looks fine.", delta: true }),
      JSON.stringify({ type: "result", status: "success", stats: { total_tokens: 2, input_tokens: 1, output_tokens: 1, cached: 0, input: 1 } }),
    ].join("\n");
    assert.equal(summarizeGeminiTranscript(plain, 0).stop_reason, "verdict_missing:no_toon_block");
  });
});

describe("SC2: per-provider env for the model call", () => {
  test("the closed network's model env is the proxy alone", async () => {
    const network = await openClosedNetwork(
      { name: "cr-gemini-env", outDir: tempDir("gemini-net-"), env: {}, providers: [claude, gemini] },
      { docker: stubDocker(), followLogs: () => async () => {}, isAlive: () => true },
    );
    try {
      assert.deepEqual(network.modelEnv, { HTTPS_PROXY: PROXY_URL });
    } finally {
      await network.close();
    }
  });

  test("a Claude model call keeps the docker exec arguments it had before", async () => {
    const model = new DockerModel("cr-review", { HTTPS_PROXY: PROXY_URL }, undefined, [claude]);
    assert.deepEqual(model.command(CLAUDE_ARGV, claude.runEnv), [
      "docker", "exec", "-i",
      "--env", "ANTHROPIC_API_KEY",
      "--env", "PYTHONPATH=/testbed",
      "--env", `PATH=${TESTBED_BIN}:/opt/miniconda3/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`,
      "--env", "LANG=C.UTF-8",
      "--env", "LC_ALL=C.UTF-8",
      "--env", `HTTPS_PROXY=${PROXY_URL}`,
      "--env", "DISABLE_TELEMETRY=1",
      "--env", "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1",
      "-w", "/testbed", "cr-review",
      ...CLAUDE_ARGV,
    ]);
  });

  test("a Gemini model call gets its key, home and settings path and no Claude variable", () => {
    const model = new DockerModel("cr-review", { HTTPS_PROXY: PROXY_URL }, undefined, [gemini]);
    const envs = envAssignments(model.command(["gemini"], gemini.runEnv));
    for (const expected of ["GEMINI_API_KEY", "GEMINI_CLI_HOME=/gemini-home", `GEMINI_CLI_SYSTEM_SETTINGS_PATH=${SYSTEM_SETTINGS_PATH}`, `HTTPS_PROXY=${PROXY_URL}`]) {
      assert.ok(envs.includes(expected), expected);
    }
    assert.ok(!envs.some((assignment) => /CLAUDE|TELEMETRY|ANTHROPIC/.test(assignment)), envs.join(" "));
  });

  test("vm-run reads one secret per provider of --models, Claude's under its existing name", () => {
    const registry = loadModelRegistry(vendorConfig());
    assert.deepEqual(modelsProviders(null, registry), [claude]);
    assert.deepEqual(modelsProviders(`claude-opus-5-5,${GEMINI_MODEL},${CODEX_MODEL}`, registry), [claude, gemini, codex]);
    assert.deepEqual(modelsProviders(GEMINI_MODEL, registry), [gemini]);
    assert.deepEqual(
      [apiKeySecret(claude), apiKeySecret(gemini), apiKeySecret(codex)],
      [API_KEY_SECRET, "cr-gemini-api-key", "cr-codex-api-key"],
    );
  });
});

describe("SC3: provider-aware preflight", () => {
  test("the network preflight admits the egress host of every provider in the run", async () => {
    const container = new StubContainer("b", [], [
      [`https://${gemini.egressHost}/ --proxy`, { code: 0, stdout: "200" }],
      [`https://${codex.egressHost}/ --proxy`, { code: 56, stdout: "403" }],
    ]);
    const checks = await networkPreflight(container, PROXY_URL, [claude, gemini, codex]);
    assert.deepEqual(
      checks.map((check) => [check.id, check.passed]),
      [
        ["direct_github_blocked", true],
        ["direct_metadata_blocked", true],
        ["proxy_refuses_github", true],
        ["proxy_admits_anthropic", true],
        ["proxy_admits_gemini", true],
        ["proxy_admits_codex", false],
      ],
    );
    assert.deepEqual([proxyCheckId(claude), proxyCheckId(gemini)], ["proxy_admits_anthropic", "proxy_admits_gemini"]);
  });

  for (const [provider, expected] of [[claude, true], [gemini, false], [codex, false]] as Array<[Provider, boolean]>) {
    test(`the effort variable check ${expected ? "runs" : "does not run"} for ${provider.name}`, async () => {
      const container = new StubContainer("b".repeat(40), []);
      const result = await applyAndPreflight(container, {
        baseCommit: "b".repeat(40),
        patch: "",
        testPatch: "",
        goldPatch: "",
        hostEnv: { CLAUDE_CODE_EFFORT_LEVEL: "high" },
        provider,
      });
      const ids = result.checks.map((check) => check.id);
      assert.equal(ids.includes("effort_env_unset_on_host"), expected);
      assert.equal(ids.includes("effort_env_unset_in_container"), expected);
      assert.equal(container.calls.some((call) => call.startsWith("printenv")), expected);
    });
  }
});

describe("SC4: reuse checks read the run's provider", () => {
  const registry = loadModelRegistry(vendorConfig());
  const base = planRuns(readSmokePatches(), 7)[0];

  function vendorRun(model: string): PlannedRun {
    return { ...base, model, effort: "high" };
  }

  function vendorRecord(run: PlannedRun, provider: Provider, overrides: Partial<RunRecord> = {}): RunRecord {
    const argv = provider.reviewArgv({ model: run.model, effort: run.effort, budgetUsd: "4", tools: armProfile(run.arm).tools });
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
      input_tokens: 1,
      output_tokens: 1,
      thinking_tokens: null,
      cache_read_tokens: 0,
      cache_write_tokens: 0,
      cost_usd: 0.5,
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

  for (const [model, provider] of [[GEMINI_MODEL, gemini], [CODEX_MODEL, codex]] as Array<[string, Provider]>) {
    test(`a ${provider.name} record with its own effort and CLI version is reusable`, () => {
      const run = vendorRun(model);
      assert.equal(provider.commandEffort(vendorRecord(run, provider).command ?? []), "high");
      assert.equal(reuseRejection(run, vendorRecord(run, provider), run.patch, { seed: 7 }, registry), null);
    });

    test(`a ${provider.name} record run at another effort or CLI version is rejected`, () => {
      const run = vendorRun(model);
      const lowCommand = vendorRecord({ ...run, effort: "low" }, provider).command;
      assert.equal(reuseRejection(run, vendorRecord(run, provider, { command: lowCommand }), run.patch, { seed: 7 }, registry), "effort_mismatch");
      assert.equal(reuseRejection(run, vendorRecord(run, provider, { effort: "low" }), run.patch, { seed: 7 }, registry), "effort_mismatch");
      assert.equal(
        reuseRejection(run, vendorRecord(run, provider, { cli_version: claude.cliVersion }), run.patch, { seed: 7 }, registry),
        "cli_version_mismatch",
      );
    });
  }

  test("a Claude record is judged as before", () => {
    const run = { ...base, effort: "high" };
    const record = vendorRecord(run, claude);
    assert.equal(claude.commandEffort(record.command ?? []), "high");
    assert.equal(reuseRejection(run, record, run.patch, { seed: 7 }), null);
    assert.equal(reuseRejection(run, { ...record, command: ["claude", "--effort", "low"] }, run.patch, { seed: 7 }), "effort_mismatch");
    assert.equal(reuseRejection(run, { ...record, cli_version: codex.cliVersion }, run.patch, { seed: 7 }), "cli_version_mismatch");
  });
});

describe("SC5: the reviewer image", () => {
  test("installs Node and gemini-cli 0.71.1 from sha256-pinned tarballs, Node off PATH", () => {
    assert.ok(DOCKERFILE.includes(`https://registry.npmjs.org/@google/gemini-cli/-/gemini-cli-${gemini.cliVersion}.tgz`));
    assert.match(DOCKERFILE, /echo "[0-9a-f]{64}  \/tmp\/gemini\.tgz" \| sha256sum -c -/);
    assert.match(DOCKERFILE, /https:\/\/nodejs\.org\/dist\/v24\.\d+\.\d+\/node-v24\.\d+\.\d+-linux-x64\.tar\.gz/);
    assert.match(DOCKERFILE, /echo "[0-9a-f]{64}  \/tmp\/node\.tgz" \| sha256sum -c -/);
    assert.ok(DOCKERFILE.includes("exec /opt/node/bin/node /opt/gemini-cli/bundle/gemini.js"));
    assert.ok(!/ln -s \/opt\/node/.test(DOCKERFILE));
  });
});
