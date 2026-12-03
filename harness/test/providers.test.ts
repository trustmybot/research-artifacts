import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import { ARMS, armProfile } from "../conditions/arms.ts";
import { EFFORTS, loadModelRegistry, MODELS, MODELS_CONFIG_PATH, providerOf } from "../models.ts";
import { claude } from "../providers/claude.ts";
import { PROVIDERS } from "../providers/index.ts";
import { claudeArgv, reviewArgv } from "../run-review.ts";
import { summarizeTranscript } from "../transcript.ts";

const FIXTURES = join(import.meta.dirname, "..", "fixtures");

function configWith(edit: (config: { default_model: string; models: Array<Record<string, unknown>> }) => void): string {
  const config = JSON.parse(readFileSync(MODELS_CONFIG_PATH, "utf8"));
  edit(config);
  const path = join(mkdtempSync(join(tmpdir(), "models-config-")), "models.json");
  writeFileSync(path, JSON.stringify(config));
  return path;
}

describe("models config", () => {
  test("a Claude model is added by a config entry alone", () => {
    const path = configWith((config) => {
      config.models.push({ id: "claude-mythos-6", provider: "claude", short_name: "mythos", efforts: ["low", "xhigh"] });
    });
    const registry = loadModelRegistry(path);
    assert.ok(registry.isModel("claude-mythos-6"));
    assert.equal(registry.shortModel("claude-mythos-6"), "mythos");
    assert.equal(registry.providerOf("claude-mythos-6"), claude);
    assert.deepEqual(registry.parseModels("claude-mythos-6:xhigh,claude-opus-5-5"), [
      { model: "claude-opus-5-5", effort: null },
      { model: "claude-mythos-6", effort: "xhigh" },
    ]);
    assert.equal(registry.parseModels("claude-mythos-6:medium"), null);
    assert.equal(registry.parseModels("claude-opus-5-5:xhigh"), null);
  });

  test("the shipped config loads with every model on a known provider", () => {
    const registry = loadModelRegistry();
    assert.deepEqual(registry.models, MODELS);
    for (const model of MODELS) assert.equal(providerOf(model), PROVIDERS[providerOf(model).name]);
  });

  const invalid: Array<[string, Parameters<typeof configWith>[0], RegExp]> = [
    ["an unknown provider", (config) => void (config.models[0].provider = "nobody"), /unknown provider nobody/],
    ["a duplicate id", (config) => void config.models.push({ ...config.models[0], short_name: "x" }), /distinct id/],
    ["a duplicate short name", (config) => void config.models.push({ ...config.models[0], id: "x" }), /distinct short_name/],
    ["an empty efforts list", (config) => void (config.models[0].efforts = []), /efforts/],
    ["an id with a colon", (config) => void (config.models[0].id = "a:b"), /id without/],
    ["a default model that is not listed", (config) => void (config.default_model = "x"), /default_model/],
    ["no models", (config) => void (config.models = []), /non-empty/],
  ];
  for (const [name, edit, message] of invalid) {
    test(`refuses ${name}`, () => {
      assert.throws(() => loadModelRegistry(configWith(edit)), message);
    });
  }
});

describe("claude provider", () => {
  test("claudeArgv is the dev argv for every arm and effort", () => {
    for (const arm of ARMS) for (const effort of EFFORTS) {
      const { tools } = armProfile(arm);
      const expected = [
        "claude", "-p", "--model", "claude-sonnet-5-5", "--effort", effort, "--setting-sources", "",
        "--strict-mcp-config", "--output-format", "stream-json", "--verbose", "--thinking-display", "summarized",
        "--no-session-persistence", "--max-budget-usd", "5", "--tools", tools, "--allowedTools", tools,
      ];
      assert.deepEqual(claudeArgv(effort, "5", "claude-sonnet-5-5", arm), expected);
      assert.deepEqual(reviewArgv(effort, "5", "claude-sonnet-5-5", arm), expected);
    }
  });

  test("the transcript parser is the Claude Code stream-json summary", () => {
    for (const fixture of ["transcript.jsonl", "skill-transcript.jsonl"]) {
      const stream = readFileSync(join(FIXTURES, fixture), "utf8");
      assert.deepEqual(claude.summarizeTranscript(stream, 0), summarizeTranscript(stream, 0));
    }
  });
});
