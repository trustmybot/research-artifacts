import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import { ARMS, armProfile } from "../conditions/arms.ts";
import { loadModelRegistry, MODEL_REGISTRY, MODELS, MODELS_CONFIG_PATH, tokenCostUsd } from "../models.ts";
import { claude } from "../providers/claude.ts";
import { codex, codexProvider, summarizeCodexTranscript } from "../providers/codex.ts";
import { PROVIDERS } from "../providers/index.ts";
import { assertProviderRunsArm, UsageError } from "../run-review.ts";
import { DockerModel, RUN_FILES_CHECK, StubContainer, writeRunFiles } from "../runners.ts";
import { assertBatchModelsRunnable, parseBatchCli } from "../smoke/run-batch.ts";
import { extractVerdict } from "../transcript.ts";

const FIXTURES = join(import.meta.dirname, "fixtures");
const TRANSCRIPT = readFileSync(join(FIXTURES, "codex-transcript.jsonl"), "utf8");
const TURN_FAILED = readFileSync(join(FIXTURES, "codex-turn-failed.jsonl"), "utf8");
const DOCKERFILE = readFileSync(join(import.meta.dirname, "..", "docker", "Dockerfile"), "utf8");
const PRICED = "gpt-test";
const UNPRICED = "gpt-unpriced";
const PRICE = { input: 1.25, cached_input: 0.125, output: 10 };
const CODEX_EFFORTS = ["minimal", "low", "medium", "high", "xhigh"];

function tempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function codexConfig(extra: Array<Record<string, unknown>> = []): string {
  const config = JSON.parse(readFileSync(MODELS_CONFIG_PATH, "utf8"));
  config.models.push(
    { id: PRICED, provider: "codex", short_name: "gpt", efforts: CODEX_EFFORTS, usd_per_mtok: PRICE },
    { id: UNPRICED, provider: "codex", short_name: "gptu", efforts: ["low"] },
    ...extra,
  );
  const path = join(tempDir("codex-models-"), "models.json");
  writeFileSync(path, JSON.stringify(config));
  return path;
}

function expectedArgv(model: string, effort: string, sandboxArgs: string[]): string[] {
  return [
    "codex", "exec", "--json", "-m", model, "-c", `model_reasoning_effort=${effort}`, "-a", "never",
    ...sandboxArgs,
    "-c", 'web_search="disabled"', "-c", "analytics.enabled=false", "-c", 'otel.metrics_exporter="none"',
    "-c", "check_for_update_on_startup=false",
    "--ignore-user-config", "--ignore-rules", "--ephemeral", "--skip-git-repo-check", "-",
  ];
}

function batchArgs(model: string, ...extra: string[]): string[] {
  return [
    "--run-id", "r", "--condition", "cr-effort-claude-opus-5.5", "--seed", "1", "--vm-type", "v",
    "--out", tempDir("codex-batch-"), "--models", model, ...extra,
  ];
}

describe("SC1: codex review argv", () => {
  const bashArms = ARMS.filter((arm) => armProfile(arm).tools.split(",").includes("Bash"));
  const otherArms = ARMS.filter((arm) => !bashArms.includes(arm));

  test("the shipped arms include both kinds, so both branches are exercised", () => {
    assert.ok(bashArms.length > 0 && otherArms.length > 0);
  });

  test("an arm that grants Bash gets the full flag set at every effort, bypassing Codex's own sandbox by default", () => {
    for (const arm of bashArms) for (const effort of CODEX_EFFORTS) {
      const invocation = { model: PRICED, effort, budgetUsd: "5", tools: armProfile(arm).tools };
      assert.deepEqual(codex.reviewArgv(invocation), expectedArgv(PRICED, effort, ["--dangerously-bypass-approvals-and-sandbox"]));
    }
  });

  test("the sandboxed provider asks Codex for workspace-write instead", () => {
    const invocation = { model: PRICED, effort: "high", budgetUsd: "5", tools: "Read,Bash" };
    assert.deepEqual(
      codexProvider({ sandboxed: true }).reviewArgv(invocation),
      expectedArgv(PRICED, "high", ["-s", "workspace-write"]),
    );
  });

  test("an arm without Bash is refused, by the argv builder and as a usage error", () => {
    for (const arm of otherArms) {
      const tools = armProfile(arm).tools;
      assert.throws(() => codex.reviewArgv({ model: PRICED, effort: "low", budgetUsd: "5", tools }), /include Bash/);
      assert.throws(() => assertProviderRunsArm(codex, arm), (error) => error instanceof UsageError && /--arm/.test(error.message));
    }
    assert.throws(() => codex.reviewArgv({ model: PRICED, effort: "low", budgetUsd: "5", tools: "Read,Bashful" }), /include Bash/);
  });

  test("Claude runs every arm", () => {
    for (const arm of ARMS) assert.doesNotThrow(() => assertProviderRunsArm(claude, arm));
  });

  test("codex is a registered provider with its own key, host and pinned CLI", () => {
    assert.equal(PROVIDERS.codex, codex);
    assert.deepEqual(
      [codex.apiKeyEnv, codex.egressHost, codex.cliVersion, codex.reportsCostUsd],
      ["CODEX_API_KEY", "api.openai.com", "0.172.0", false],
    );
  });
});

describe("SC2: codex transcript parser", () => {
  test("a finished turn yields the verdict the existing extractor reads from the last agent message", () => {
    const summary = summarizeCodexTranscript(TRANSCRIPT, 0);
    const message = TRANSCRIPT.trim().split("\n").map((line) => JSON.parse(line))
      .findLast((event) => event.item?.type === "agent_message").item.text;
    const verdict = extractVerdict(message);
    assert.ok(!("failure" in verdict));
    assert.deepEqual(
      { verdict: summary.verdict, feedback: summary.feedback, findings: summary.findings },
      verdict,
    );
    assert.equal(summary.stop_reason, "end_turn");
  });

  test("usage and work counts come from turn.completed and the completed items", () => {
    const summary = summarizeCodexTranscript(TRANSCRIPT, 0);
    assert.deepEqual(
      {
        turns: summary.turns,
        input_tokens: summary.input_tokens,
        cache_read_tokens: summary.cache_read_tokens,
        cache_write_tokens: summary.cache_write_tokens,
        output_tokens: summary.output_tokens,
        thinking_tokens: summary.thinking_tokens,
        cost_usd: summary.cost_usd,
        tool_calls: summary.tool_calls,
        bash_commands: summary.bash_commands,
        bash_test_runs: summary.bash_test_runs,
        bash_failures: summary.bash_failures,
        test_files_written: summary.test_files_written,
        thinking_blocks: summary.thinking_blocks,
        thinking_chars: summary.thinking_chars,
        skill_failure: summary.skill_failure,
        model: summary.model,
      },
      {
        turns: 1,
        input_tokens: 4000,
        cache_read_tokens: 8000,
        cache_write_tokens: 0,
        output_tokens: 900,
        thinking_tokens: 600,
        cost_usd: null,
        tool_calls: 3,
        bash_commands: 2,
        bash_test_runs: 1,
        bash_failures: 1,
        test_files_written: 1,
        thinking_blocks: 2,
        thinking_chars: "**Reading the patch**".length + "**Value is wrong**".length,
        skill_failure: "skill_missing:no_invocation",
        model: null,
      },
    );
  });

  test("turn.failed gives an error summary with no verdict", () => {
    const summary = summarizeCodexTranscript(TURN_FAILED, 1);
    assert.deepEqual(
      [summary.stop_reason, summary.verdict, summary.feedback, summary.findings, summary.turns, summary.input_tokens],
      ["verdict_absent:is_error", null, null, null, null, null],
    );
  });

  test("an error event with no turn end is an error; a transient error before turn.completed is not", () => {
    const fatal = TURN_FAILED.split("\n").filter((line) => !line.includes("turn.failed")).join("\n");
    assert.equal(summarizeCodexTranscript(fatal, 1).stop_reason, "verdict_absent:is_error");
    assert.ok(TRANSCRIPT.includes('"type":"error"'));
    assert.equal(summarizeCodexTranscript(TRANSCRIPT, 0).stop_reason, "end_turn");
  });

  test("a stream cut off before the turn ends records a timeout or the exit code", () => {
    const partial = TRANSCRIPT.split("\n").filter((line) => !line.includes("turn.completed") && !line.includes('"error"')).join("\n");
    assert.equal(summarizeCodexTranscript(partial, 137, true).stop_reason, "verdict_absent:timeout");
    assert.equal(summarizeCodexTranscript(partial, 1).stop_reason, "verdict_absent:no_result_event:exit_1");
    assert.equal(summarizeCodexTranscript("", 1).stop_reason, "verdict_absent:no_result_event:exit_1");
  });

  test("a final message without a verdict block is a verdict failure", () => {
    const plain = [
      JSON.stringify({ type: "item.completed", item: { id: "m", type: "agent_message", text: "Looks fine." } }),
      JSON.stringify({ type: "turn.completed", usage: { input_tokens: 10, cached_input_tokens: 0, output_tokens: 1 } }),
    ].join("\n");
    assert.equal(summarizeCodexTranscript(plain, 0).stop_reason, "verdict_missing:no_toon_block");
  });
});

describe("SC3: token-priced cost and the batch's price gate", () => {
  test("a priced Codex model costs its tokens at the configured per-million prices", () => {
    const registry = loadModelRegistry(codexConfig());
    const summary = summarizeCodexTranscript(TRANSCRIPT, 0);
    const expected = (4000 * PRICE.input + 8000 * PRICE.cached_input + 900 * PRICE.output) / 1_000_000;
    assert.ok(Math.abs((registry.costUsd(PRICED, summary) ?? Number.NaN) - expected) < 1e-12);
    assert.deepEqual(registry.priceOf(PRICED), { input: 1.25, cachedInput: 0.125, output: 10 });
    assert.equal(registry.costUsd(UNPRICED, summary), null);
    assert.equal(tokenCostUsd({ input: 1, cachedInput: 1, output: 1 }, { ...summary, output_tokens: null }), null);
  });

  test("Claude models need no price because Claude Code reports USD", () => {
    for (const model of MODELS) {
      assert.equal(MODEL_REGISTRY.priceOf(model), null);
      assert.ok(MODEL_REGISTRY.isMetered(model));
    }
  });

  test("the batch refuses an unpriced non-Claude model at parse time, fake or real", () => {
    const registry = loadModelRegistry(codexConfig());
    assert.equal(registry.isMetered(UNPRICED), false);
    for (const extra of [["--fake"], []]) {
      assert.throws(
        () => parseBatchCli(batchArgs(UNPRICED, ...extra), { CODEX_API_KEY: "k" }, registry),
        (error) => error instanceof UsageError && error.message.includes(UNPRICED) && /usd_per_mtok/.test(error.message),
      );
    }
  });

  test("the batch accepts a priced Codex model and asks for its key", () => {
    const registry = loadModelRegistry(codexConfig());
    const parsed = parseBatchCli(batchArgs(`${PRICED}:high`), { CODEX_API_KEY: "k" }, registry);
    assert.deepEqual(parsed.models, [{ model: PRICED, effort: "high" }]);
    assert.throws(() => parseBatchCli(batchArgs(PRICED), {}, registry), /CODEX_API_KEY/);
  });

  test("the batch refuses a Codex model on an arm without Bash", () => {
    const registry = loadModelRegistry(codexConfig());
    assert.throws(() => assertBatchModelsRunnable([{ model: PRICED, effort: null }], ["a"], registry), /--arm a/);
    assert.doesNotThrow(() => assertBatchModelsRunnable([{ model: PRICED, effort: null }], ["c"], registry));
  });

  for (const [name, price] of [
    ["a missing output price", { input: 1, cached_input: 1 }],
    ["a negative price", { input: -1, cached_input: 1, output: 1 }],
    ["a string price", { input: "1", cached_input: 1, output: 1 }],
    ["a null price", null],
  ] as const) {
    test(`models.json refuses ${name}`, () => {
      const path = codexConfig([{ id: "gpt-bad", provider: "codex", short_name: "bad", efforts: ["low"], usd_per_mtok: price }]);
      assert.throws(() => loadModelRegistry(path), /usd_per_mtok/);
    });
  }
});

describe("SC4: per-run env and files, the reviewer image and Claude unchanged", () => {
  test("Claude declares only its telemetry env per run, no files and no arm check", () => {
    assert.deepEqual(
      [claude.runEnv, claude.runFiles, claude.assertArmTools],
      [{ DISABLE_TELEMETRY: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" }, undefined, undefined],
    );
  });

  test("the codex model call gets its key env and an empty CODEX_HOME", () => {
    const model = new DockerModel("c", { HTTPS_PROXY: "http://p" }, undefined, [codex]);
    const command = model.command(["codex"], codex.runEnv);
    const envs = command.flatMap((arg, index) => (command[index - 1] === "--env" ? [arg] : []));
    assert.ok(envs.includes("CODEX_API_KEY"));
    assert.ok(envs.includes("CODEX_HOME=/codex-home"));
    assert.ok(envs.includes("HTTPS_PROXY=http://p"));
    assert.deepEqual(codex.runFiles, [{ path: "/codex-home" }]);
  });

  test("a model call without per-run env is the call it was before", () => {
    const model = new DockerModel("c", { HTTPS_PROXY: "http://p" }, undefined, [claude]);
    assert.deepEqual(model.command(["claude"]), model.command(["claude"], {}));
    assert.ok(!model.command(["claude"]).some((arg) => arg.startsWith("CODEX_")));
  });

  test("run files are created in the container, and a failed write fails the check", async () => {
    const container = new StubContainer("b".repeat(40), []);
    const files = [{ path: "/codex-home" }, { path: "/etc/tool/config.toml", content: "x = 1\n" }];
    assert.deepEqual(await writeRunFiles(container, files), {
      id: RUN_FILES_CHECK,
      passed: true,
      detail: "/codex-home, /etc/tool/config.toml",
    });
    assert.equal(container.calls[0], "mkdir -p /codex-home");
    assert.match(container.calls[1], /^sh -c .*cat > "\$1" sh \/etc\/tool\/config\.toml$/);
    assert.equal(container.stdinByCommand[1], "x = 1\n");

    const failing = new StubContainer("b".repeat(40), [], [["mkdir -p /codex-home", { code: 1, stderr: "read-only" }]]);
    const check = await writeRunFiles(failing, files);
    assert.equal(check.passed, false);
    assert.match(check.detail, /\/codex-home: exit 1 read-only/);
    assert.equal(failing.calls.length, 1);
  });

  test("the reviewer image installs the pinned Codex tarball by sha256 beside Claude Code", () => {
    const codexUrl = `https://registry.npmjs.org/@openai/codex/-/codex-${codex.cliVersion}-linux-x64.tgz`;
    assert.ok(DOCKERFILE.includes(codexUrl));
    assert.match(DOCKERFILE, /echo "[0-9a-f]{64}  \/tmp\/codex\.tgz" \| sha256sum -c -/);
    assert.ok(DOCKERFILE.includes(`claude-code-linux-x64-${claude.cliVersion}.tgz`));
  });
});
