import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { describe, test } from "node:test";

import { ARMS, ARMS_CONFIG_PATH, armProfile, CONTROL_ARM, loadArmRegistry } from "../conditions/arms.ts";
import { CONDITIONS, CONDITIONS_CONFIG_PATH, loadConditionRegistry, parseCondition, resourceNames } from "../gcp/common.ts";
import { parseCli, UsageError } from "../run-review.ts";

const NEW_CONDITION = "cr-newstudy-claude-opus-5.5";
const NEW_ARM = "z";

function scratchDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function conditionsConfig(edit: (config: { conditions: unknown[] }) => void): string {
  const config = JSON.parse(readFileSync(CONDITIONS_CONFIG_PATH, "utf8")) as { conditions: unknown[] };
  edit(config);
  const path = join(scratchDir("conditions-config-"), "conditions.json");
  writeFileSync(path, JSON.stringify(config));
  return path;
}

function armsConfig(edit: (config: { control_arm: unknown; arms: Record<string, unknown> }) => void): string {
  const dir = scratchDir("arms-config-");
  const config = JSON.parse(readFileSync(ARMS_CONFIG_PATH, "utf8")) as { control_arm: unknown; arms: Record<string, Record<string, unknown>> };
  for (const entry of Object.values(config.arms)) entry.prompt = relative(dir, join(dirname(ARMS_CONFIG_PATH), entry.prompt as string));
  mkdirSync(join(dir, NEW_ARM));
  writeFileSync(join(dir, NEW_ARM, "review-prompt.md"), "new arm prompt\n");
  edit(config);
  const path = join(dir, "arms.json");
  writeFileSync(path, JSON.stringify(config));
  return path;
}

const NEW_ARM_ENTRY = {
  prompt: `${NEW_ARM}/review-prompt.md`,
  tools: "Read,Grep",
  include_spec: false,
  include_environment: true,
  include_diff: true,
  upstream_base: false,
};

describe("conditions config", () => {
  test("a new conditions.json entry is a condition with no code change", () => {
    const registry = loadConditionRegistry(conditionsConfig((config) => config.conditions.push(NEW_CONDITION)));
    assert.equal(registry.parseCondition(NEW_CONDITION), NEW_CONDITION);
    assert.deepEqual(registry.conditions, [...CONDITIONS, NEW_CONDITION]);
    assert.ok(registry.usage.endsWith(`|${NEW_CONDITION}>`));
    assert.ok(registry.refusal.endsWith(`, ${NEW_CONDITION}`));
    assert.equal(registry.parseCondition("cr-unlisted"), null);
    assert.equal(resourceNames(NEW_CONDITION, "r1").studyLabel, "study=cr-newstudy-claude-opus-5-5");
  });

  test("the shipped config is what the module exports", () => {
    assert.deepEqual(loadConditionRegistry().conditions, CONDITIONS);
    for (const condition of CONDITIONS) assert.equal(parseCondition(condition), condition);
  });

  const refused: [string, (config: { conditions: unknown[] }) => void, RegExp][] = [
    ["an empty list", (config) => config.conditions.splice(0), /non-empty list/],
    ["a duplicate", (config) => config.conditions.push(config.conditions[0]), /distinct/],
    ["an upper-case id", (config) => config.conditions.push("CR-X"), /must match/],
    ["an id with a space", (config) => config.conditions.push("cr x"), /must match/],
    ["a non-string id", (config) => config.conditions.push(7), /must match/],
  ];
  for (const [name, edit, message] of refused) {
    test(`refuses ${name}`, () => {
      assert.throws(() => loadConditionRegistry(conditionsConfig(edit)), message);
    });
  }
});

describe("arms config", () => {
  test("a new arms.json entry plus its prompt file is an arm with no code change", () => {
    const path = armsConfig((config) => {
      config.arms[NEW_ARM] = NEW_ARM_ENTRY;
    });
    const registry = loadArmRegistry(path);
    assert.deepEqual(registry.arms, [...ARMS, NEW_ARM]);
    assert.deepEqual(registry.parseArms(`${NEW_ARM},c`), ["c", NEW_ARM]);
    assert.equal(registry.parseArms(`${NEW_ARM},${NEW_ARM}`), null);
    assert.deepEqual(registry.armProfile(NEW_ARM), {
      promptPath: join(dirname(path), NEW_ARM, "review-prompt.md"),
      tools: "Read,Grep",
      includeSpec: false,
      includeEnvironment: true,
      includeDiff: true,
      upstreamBase: false,
      authorsNote: null,
    });
    assert.ok(registry.usage.endsWith(`, ${NEW_ARM}`));
    assert.throws(() => registry.armProfile("unlisted"), /unknown arm unlisted/);
  });

  test("the shipped config is what the module exports", () => {
    const registry = loadArmRegistry();
    assert.deepEqual(registry.arms, ARMS);
    assert.equal(registry.controlArm, CONTROL_ARM);
    for (const arm of ARMS) assert.deepEqual(registry.armProfile(arm), armProfile(arm));
  });

  type ArmsEdit = (config: { control_arm: unknown; arms: Record<string, unknown> }) => void;
  const refused: [string, ArmsEdit, RegExp][] = [
    ["no arms", (config) => (config.arms = {}), /non-empty object/],
    ["an unlisted control arm", (config) => (config.control_arm = "zz"), /control_arm must name a listed arm/],
    ["an arm id with a comma", (config) => (config.arms["x,y"] = NEW_ARM_ENTRY), /must match/],
    ["a missing prompt file", (config) => (config.arms[NEW_ARM] = { ...NEW_ARM_ENTRY, prompt: "none.md" }), /does not exist/],
    ["a missing tools list", (config) => (config.arms[NEW_ARM] = { ...NEW_ARM_ENTRY, tools: "" }), /needs a tools list/],
    ["a non-boolean flag", (config) => (config.arms[NEW_ARM] = { ...NEW_ARM_ENTRY, include_diff: "yes" }), /include_diff true or false/],
  ];
  for (const [name, edit, message] of refused) {
    test(`refuses ${name}`, () => {
      assert.throws(() => loadArmRegistry(armsConfig(edit)), message);
    });
  }
});

describe("run-review.ts flag order", () => {
  test("an invalid --effort is reported before an invalid --model", () => {
    assert.throws(
      () => parseCli(["--condition", CONDITIONS[0], "--fake", "--effort", "max", "--model", "bogus"], {}),
      (error: unknown) => error instanceof UsageError && /^--effort must be one of /.test(error.message),
    );
  });
});
