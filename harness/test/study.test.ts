import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import "./gcp-test-infra.ts";

import { BUCKET_NAME, type Exec, type ExecResult } from "../gcp/common.ts";
import { runLauncher, type LaunchDeps } from "../gcp/launch.ts";
import { renderStartupScript } from "../gcp/startup-script.ts";
import { runVm, type VmDeps } from "../gcp/vm-run.ts";
import { INFRA } from "../gcp/common.ts";
import { parseModels } from "../models.ts";
import { COLUMNS } from "../results-csv.ts";
import { planShard, readSmokePatches } from "../smoke/run-batch.ts";
import { REPO_ROOT } from "../sources.ts";
import { expandGrid } from "../study/grid.ts";
import {
  loadStudy,
  readStudy,
  StudyError,
  studyPath,
  validateStudy,
  type StudyManifest,
} from "../study/manifest.ts";

const CLI = join(REPO_ROOT, "harness", "smoke", "run-batch.ts");
const FIXTURES = join(import.meta.dirname, "fixtures");
const STUDIES = "harness/test/fixtures/studies";
const PATCHES = readSmokePatches();
const OLD_PLANS = JSON.parse(readFileSync(join(FIXTURES, "study-old-mode-plans.json"), "utf8")) as Record<string, unknown[]>;

type OldFlags = [repeat: number | null, arms: string[] | null, models: string | null];

const OLD_MODES: Record<string, { flags: OldFlags; study: string }> = {
  "effort-sweep": { flags: [null, null, null], study: "effort-sweep" },
  repeat: { flags: [2, null, null], study: "repeat" },
  arms: { flags: [null, ["c", "e1", "e2b", "e2g"], null], study: "arms" },
  models: { flags: [null, null, "claude-opus-5-5,claude-haiku-5-5:high"], study: "models" },
  "arms-models": { flags: [null, ["c", "skill"], "claude-opus-5-5,claude-sonnet-5-5:low"], study: "arms-models" },
};

function fixtureStudy(name: string): string {
  return `${STUDIES}/${name}.json`;
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "cr-study-"));
}

function project(runs: Array<{ patch: { instance_id: string }; name: string; effort: string; arm: string; model: string; runOrder: number }>) {
  return runs.map(({ patch, name, effort, arm, model, runOrder }) => ({
    instance_id: patch.instance_id,
    name,
    effort,
    arm,
    model,
    run_order: runOrder,
  }));
}

function readJson(...path: string[]) {
  return JSON.parse(readFileSync(join(...path), "utf8"));
}

function batch(args: string[]) {
  return spawnSync(process.execPath, [CLI, "--run-id", "t", "--vm-type", "stub", ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { PATH: process.env.PATH },
    timeout: 60_000,
  });
}

function sha256File(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function validManifest(): Record<string, unknown> {
  return readJson(REPO_ROOT, fixtureStudy("effort-sweep"));
}

describe("SC1: loadStudy", () => {
  test("loads a fixture by path into a typed manifest with defaults filled in", () => {
    const manifest = loadStudy(fixtureStudy("effort-sweep"));
    assert.equal(manifest.id, "fixture-effort-sweep");
    assert.equal(manifest.condition, "cr-effort-claude-opus-5.5");
    assert.deepEqual(manifest.run.repeats, [1]);
    assert.deepEqual(manifest.run.name_parts, []);
    assert.deepEqual(manifest.run.models, [{ model: "claude-opus-5-5", efforts: ["low", "medium", "high"] }]);
  });

  test("a study ID resolves to osf/<id>/study.json and the manifest id must match it", () => {
    assert.equal(studyPath("cr-effort-claude-opus-5.5"), join(REPO_ROOT, "osf", "cr-effort-claude-opus-5.5", "study.json"));
    const root = tempDir();
    mkdirSync(join(root, "osf", "fixture-effort-sweep"), { recursive: true });
    mkdirSync(join(root, "harness", "smoke"), { recursive: true });
    cpSync(join(REPO_ROOT, "harness", "smoke", "smoke-patches.json"), join(root, "harness", "smoke", "smoke-patches.json"));
    writeFileSync(join(root, "osf", "fixture-effort-sweep", "study.json"), JSON.stringify(validManifest()));
    assert.equal(loadStudy("fixture-effort-sweep", { root }).id, "fixture-effort-sweep");
    mkdirSync(join(root, "osf", "other-study"), { recursive: true });
    writeFileSync(join(root, "osf", "other-study", "study.json"), JSON.stringify(validManifest()));
    assert.throws(() => loadStudy("other-study", { root }), /id fixture-effort-sweep does not match its directory other-study/);
  });

  test("one error lists every problem: unknown keys, missing fields, registry misses and a missing patches file", () => {
    let caught: unknown;
    try {
      loadStudy(fixtureStudy("invalid"));
    } catch (error) {
      caught = error;
    }
    assert.ok(caught instanceof StudyError);
    assert.deepEqual([...caught.problems].sort(), [
      'condition "cr-not-a-condition" is not in conditions.json',
      'run.arms "z9" is not in conditions/arms.json; known: c, e1, e2b, e2g, a, b, skill, tmbcr',
      'run.models[0].efforts "max" is not an effort of claude-opus-5-5; known: low, medium, high',
      'run.models[1].model "gpt-unknown" is not in models.json; known: claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5',
      "run.models[0] has unknown key temperature",
      "run.patches harness/test/fixtures/studies/no-such-patches.json does not exist",
      "run.seed must be a non-negative integer",
      "run has unknown key budget",
      "run is missing required field seed",
      "the manifest has unknown key colour",
      "the manifest is missing required field analysis",
    ].sort());
    assert.match(caught.message, /invalid\.json: 11 problems\n- /);
  });

  const invalid: Array<[string, (manifest: Record<string, any>) => void, RegExp]> = [
    ["a missing run", (m) => delete m.run, /missing required field run/],
    ["a review budget above the batch budget", (m) => Object.assign(m.run, { review_budget_usd: 3, batch_budget_usd: 2 }), /above run.batch_budget_usd/],
    ["a review budget above the $4 cap", (m) => Object.assign(m.run, { review_budget_usd: 5 }), /at most 4/],
    ["a repeat count of 0", (m) => Object.assign(m.run, { repeats: 0 }), /run.repeats/],
    ["repeated repeat numbers", (m) => Object.assign(m.run, { repeats: [2, 2] }), /run.repeats/],
    ["a duplicate arm", (m) => Object.assign(m.run, { arms: ["c", "c"] }), /run.arms must be/],
    ["a duplicate model", (m) => m.run.models.push(m.run.models[0]), /more than once/],
    ["a patches path outside the repo", (m) => Object.assign(m.run, { patches: "../outside.json" }), /outside the repo/],
    ["one shard", (m) => Object.assign(m.run, { shards: 1 }), /run.shards/],
    ["an unknown name part", (m) => Object.assign(m.run, { name_parts: ["effort"] }), /run.name_parts must be/],
    ["name parts that leave varying arms out", (m) => Object.assign(m.run, { arms: ["c", "e1"], name_parts: [] }), /must include arm/],
    ["an analysis that is not an object", (m) => Object.assign(m, { analysis: [] }), /analysis must be an object/],
    ["a version of 0", (m) => Object.assign(m, { version: 0 }), /version must be/],
  ];
  for (const [name, mutate, expected] of invalid) {
    test(`refuses ${name}`, () => {
      const manifest = validManifest() as Record<string, any>;
      mutate(manifest);
      const { problems } = validateStudy(manifest);
      assert.ok(problems.some((problem) => expected.test(problem)), problems.join("\n"));
    });
  }

  test("a file that is not JSON or does not exist is one problem", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "broken.json"), "{");
    assert.throws(() => readStudy(join(dir, "broken.json")), /1 problem\n- the manifest is not valid JSON/);
    assert.throws(() => readStudy(join(dir, "absent.json")), /1 problem\n- cannot read the manifest/);
  });

  test("readStudy records the sha256 of the manifest bytes", () => {
    const file = readStudy(fixtureStudy("repeat"));
    assert.equal(file.sha256, sha256File(join(REPO_ROOT, fixtureStudy("repeat"))));
    assert.equal(file.manifest.version, "2026-11-24");
  });
});

describe("SC2: expandGrid", () => {
  test("the committed plans still come from the old flags", () => {
    for (const [mode, { flags: [repeat, arms, models] }] of Object.entries(OLD_MODES)) {
      const cells = models === null ? null : parseModels(models);
      for (const shard of [null, { index: 1, count: 2 }]) {
        const key = shard === null ? mode : `${mode}@1/2`;
        assert.deepEqual(project(planShard(PATCHES, 7, shard, repeat, arms, cells)), OLD_PLANS[key], key);
      }
    }
  });

  for (const [mode, { study }] of Object.entries(OLD_MODES)) {
    test(`a manifest equivalent to the ${mode} flags plans exactly the old runs, in order, sharded or not`, () => {
      const manifest = loadStudy(fixtureStudy(study));
      assert.deepEqual(project(expandGrid(manifest, PATCHES)), OLD_PLANS[mode]);
      assert.deepEqual(project(expandGrid(manifest, PATCHES, { index: 1, count: 2 })), OLD_PLANS[`${mode}@1/2`]);
    });
  }

  test("each patch's cells are shuffled by the seed and every run carries its repeat number", () => {
    const manifest: StudyManifest = loadStudy(fixtureStudy("effort-sweep"));
    const repeated = { ...manifest, run: { ...manifest.run, repeats: [1, 2], name_parts: ["repeat" as const] } };
    const plan = expandGrid(repeated, PATCHES);
    assert.equal(plan.length, PATCHES.length * 3 * 2);
    assert.equal(new Set(plan.map((run) => run.name)).size, plan.length);
    for (const [index, patch] of PATCHES.entries()) {
      const runs = plan.slice(index * 6, index * 6 + 6);
      assert.ok(runs.every((run) => run.patch === patch));
      assert.deepEqual(runs.map((run) => `${run.effort}-r${run.repeatNumber}`).sort(), ["high-r1", "high-r2", "low-r1", "low-r2", "medium-r1", "medium-r2"]);
    }
    assert.deepEqual(expandGrid(repeated, PATCHES), plan);
    const reseeded = expandGrid({ ...repeated, run: { ...repeated.run, seed: 8 } }, PATCHES);
    assert.notDeepEqual(reseeded.map((run) => run.name), plan.map((run) => run.name));
  });

  test("a shard keeps runs whose patch index % n == k, with the full plan's order", () => {
    const manifest = loadStudy(fixtureStudy("repeat"));
    const full = expandGrid(manifest, PATCHES);
    const shard = expandGrid(manifest, PATCHES, { index: 0, count: 2 });
    assert.deepEqual(shard.map((run) => run.patch.instance_id), [PATCHES[0].instance_id, PATCHES[2].instance_id]);
    assert.deepEqual(shard, full.filter((run) => PATCHES.indexOf(run.patch) % 2 === 0));
    assert.throws(() => expandGrid(manifest, PATCHES, { index: 0, count: 3 }), /does not match the 2 shards/);
  });
});

describe("SC3 and SC4: run-batch --study", () => {
  test("a --fake run takes its design from the manifest and records the study and results.csv", () => {
    const out = tempDir();
    const child = batch(["--study", fixtureStudy("effort-sweep"), "--out", out, "--fake"]);
    assert.equal(child.status, 0, child.stderr);
    const manifest = loadStudy(fixtureStudy("effort-sweep"));
    const sha = sha256File(join(REPO_ROOT, fixtureStudy("effort-sweep")));
    const preflight = readJson(out, "preflight-report.json");
    const summary = readJson(out, "summary.json");
    for (const report of [preflight, summary]) {
      assert.equal(report.study_id, "fixture-effort-sweep");
      assert.equal(report.study_version, 1);
      assert.equal(report.study_sha256, sha);
      assert.equal(report.seed, 7);
      assert.equal(report.batch_budget_usd, 20);
      assert.equal(report.review_reserve_usd, 4);
    }
    assert.equal(preflight.patches_file, "harness/smoke/smoke-patches.json");
    const planned = expandGrid(manifest, PATCHES).map((run) => run.name);
    assert.deepEqual(preflight.runs.map((run: { name: string }) => run.name), planned);
    assert.deepEqual(summary.runs.map((run: { run: string }) => run.run), planned);
    assert.equal(summary.stop_reason, "completed");
    const csv = readFileSync(join(out, "results.csv"), "utf8").split("\r\n");
    assert.equal(csv[0], [...COLUMNS, "limit_rerun_of"].join(","));
    assert.deepEqual(csv.slice(1, -1).map((row) => row.split(",")[0]), [...planned].sort());
    assert.equal(csv.at(-1), "");
  });

  test("a flag run writes results.csv too and records no study", () => {
    const out = tempDir();
    const child = batch(["--condition", "cr-effort-claude-opus-5.5", "--seed", "7", "--out", out, "--fake"]);
    assert.equal(child.status, 0, child.stderr);
    const summary = readJson(out, "summary.json");
    assert.deepEqual([summary.study_id, summary.study_version, summary.study_sha256], [null, null, null]);
    const rows = readFileSync(join(out, "results.csv"), "utf8").trimEnd().split("\r\n");
    assert.equal(rows.length, 1 + readdirSync(join(out, "runs")).length);
  });

  const conflicts: Array<[string, string[]]> = [
    ["condition", ["--condition", "cr-effort-claude-opus-5.5"]],
    ["seed", ["--seed", "7"]],
    ["patches", ["--patches", "harness/smoke/smoke-patches.json"]],
    ["models", ["--models", "claude-opus-5-5"]],
    ["arms", ["--arms", "c"]],
    ["repeat", ["--repeat", "2"]],
    ["batch-budget-usd", ["--batch-budget-usd", "5"]],
    ["review-reserve-usd", ["--review-reserve-usd", "1"]],
  ];
  for (const [flag, args] of conflicts) {
    test(`--${flag} with --study exits 2 naming it`, () => {
      const out = tempDir();
      const child = batch(["--study", fixtureStudy("effort-sweep"), ...args, "--out", out, "--fake"]);
      assert.equal(child.status, 2);
      assert.match(child.stderr, new RegExp(`^--${flag} cannot be passed with --study; the study manifest sets it\n`));
      assert.ok(!existsSync(join(out, "preflight-report.json")));
    });
  }

  test("--unusable-limit conflicts only when the manifest sets it", () => {
    const refused = batch(["--study", fixtureStudy("arms-models"), "--unusable-limit", "2", "--out", tempDir(), "--fake"]);
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /^--unusable-limit cannot be passed with --study/);
    const out = tempDir();
    const allowed = batch(["--study", fixtureStudy("effort-sweep"), "--unusable-limit", "5", "--out", out, "--fake"]);
    assert.equal(allowed.status, 0, allowed.stderr);
    assert.equal(readJson(out, "summary.json").unusable_limit, 5);
  });

  test("an invalid manifest or a shard count the manifest contradicts exits 2", () => {
    const invalid = batch(["--study", fixtureStudy("invalid"), "--out", tempDir(), "--fake"]);
    assert.equal(invalid.status, 2);
    assert.match(invalid.stderr, /^--study: .*invalid\.json: 11 problems/);
    const shard = batch(["--study", fixtureStudy("repeat"), "--shard", "0/3", "--out", tempDir(), "--fake"]);
    assert.equal(shard.status, 2);
    assert.match(shard.stderr, /--shard 0\/3 does not match the 2 shards the study manifest declares/);
  });

  test("a sharded study run records each run's repeat number", () => {
    const out = tempDir();
    const child = batch(["--study", fixtureStudy("repeat"), "--shard", "1/2", "--out", out, "--fake"]);
    assert.equal(child.status, 0, child.stderr);
    const [run] = readdirSync(join(out, "runs"));
    assert.equal(run, OLD_PLANS["repeat@1/2"].map((entry) => (entry as { name: string }).name)[0]);
    assert.equal(readJson(out, "runs", run, "run.json").repeat_number, 2);
  });
});

const OK: ExecResult = { code: 0, stdout: "", stderr: "" };
const SHORT_SHA = "34c414f";
const FIXED_NOW = new Date("2026-10-31T21:22:38.217Z");
const RUN_ID = `20261031t212238z-${SHORT_SHA}`;
const STUDY = fixtureStudy("effort-sweep");

function recorder(respond: (argv: string[]) => ExecResult | undefined = () => undefined) {
  const calls: string[][] = [];
  const exec: Exec = (argv) => {
    calls.push(argv);
    return respond(argv) ?? OK;
  };
  return { exec, calls };
}

function has(argv: string[], ...words: string[]): boolean {
  return words.every((word) => argv.includes(word));
}

function launcherDeps(exec: Exec): LaunchDeps & { output: string[]; errors: string[] } {
  const output: string[] = [];
  const errors: string[] = [];
  return {
    exec,
    output,
    errors,
    out: (line) => output.push(line),
    err: (line) => errors.push(line),
    now: () => FIXED_NOW,
    repoRoot: "/repo",
    infra: INFRA,
  };
}

describe("SC5: GCP launch --study", () => {
  test("the dry run derives the condition, seed and models from the manifest and prints the study on the VM", () => {
    const { exec } = recorder(() => ({ ...OK, stdout: `${SHORT_SHA}\n` }));
    const deps = launcherDeps(exec);
    assert.equal(runLauncher(["start", "--study", STUDY], deps), 0, deps.errors.join("\n"));
    const printed = deps.output.join("\n");
    const runId = `${RUN_ID}-models-opus`;
    assert.ok(
      printed.includes(
        `--metadata=run-id=${runId},condition=cr-effort-claude-opus-5.5,seed=7,bucket=${BUCKET_NAME},machine-type=e2-standard-4,study=${STUDY}`,
      ),
      printed,
    );
    assert.ok(printed.includes(`# --study ${STUDY} also refuses unless ${STUDY} and harness/smoke/smoke-patches.json exist at HEAD`));
    assert.ok(printed.includes(`Run ID: ${runId}\n`));
    assert.ok(printed.includes("Condition: cr-effort-claude-opus-5.5\n"));
    assert.ok(printed.includes(`Study: ${STUDY}, version 1, sha256 ${sha256File(join(REPO_ROOT, STUDY))}\n`));
    assert.ok(printed.includes("Models: claude-opus-5-5\n"));
  });

  test("--yes checks the manifest and its patches at HEAD and puts --study, not --seed, in the startup script", () => {
    let script = "";
    const { exec, calls } = recorder((argv) => {
      if (has(argv, "instances", "create")) {
        const flag = argv.find((arg) => arg.startsWith("--metadata-from-file="));
        script = readFileSync(String(flag).split("startup-script=")[1], "utf8");
      }
      if (has(argv, "rev-parse")) return { ...OK, stdout: `${SHORT_SHA}\n` };
      if (has(argv, "for-each-ref")) return { ...OK, stdout: "refs/remotes/origin/dev\n" };
      if (has(argv, "versions", "list")) return { ...OK, stdout: "1\n" };
      if (has(argv, "instances", "list")) return { ...OK, stdout: "[]" };
      return undefined;
    });
    const deps = launcherDeps(exec);
    assert.equal(runLauncher(["start", "--study", STUDY, "--yes"], deps), 0, deps.errors.join("\n"));
    assert.ok(calls.some((argv) => has(argv, "cat-file", "-e", `HEAD:${STUDY}`)));
    assert.ok(calls.some((argv) => has(argv, "cat-file", "-e", "HEAD:harness/smoke/smoke-patches.json")));
    assert.ok(calls.some((argv) => has(argv, "versions", "list", "cr-anthropic-api-key")));
    assert.ok(script.includes(`--condition cr-effort-claude-opus-5.5 --study ${STUDY} --bucket`), script);
    assert.ok(!script.includes("--seed"));
  });

  test("a missing manifest at HEAD refuses the start", () => {
    const { exec } = recorder((argv) => {
      if (has(argv, "cat-file") && argv.includes(`HEAD:${STUDY}`)) return { ...OK, code: 1 };
      if (has(argv, "for-each-ref")) return { ...OK, stdout: "refs/remotes/origin/dev\n" };
      if (has(argv, "versions", "list")) return { ...OK, stdout: "1\n" };
      if (has(argv, "instances", "list")) return { ...OK, stdout: "[]" };
      return undefined;
    });
    const deps = launcherDeps(exec);
    assert.equal(runLauncher(["start", "--study", STUDY, "--yes"], deps), 1);
    assert.ok(deps.errors.includes(`refused: ${STUDY} does not exist at HEAD`), deps.errors.join("\n"));
  });

  const refused: Array<[string, string[], RegExp]> = [
    ["--condition", ["--condition", "cr-effort-claude-opus-5.5"], /^refused: --condition cannot be passed with --study/],
    ["--seed", ["--seed", "3"], /^refused: --seed cannot be passed with --study/],
    ["--models", ["--models", "claude-haiku-5-5"], /^refused: --models cannot be passed with --study/],
    ["an invalid manifest", ["--study", fixtureStudy("invalid")], /^refused: --study: .*11 problems/],
  ];
  for (const [name, args, expected] of refused) {
    test(`launch.ts refuses ${name} with --study and calls nothing`, () => {
      const { exec, calls } = recorder();
      const deps = launcherDeps(exec);
      const argv = args[0] === "--study" ? ["start", ...args] : ["start", "--study", STUDY, ...args];
      assert.equal(runLauncher(argv, deps), 2);
      assert.deepEqual(calls, []);
      assert.match(deps.errors.join("\n"), expected);
    });
  }

  test("--study is refused on other commands, with the checks entry and with unsafe paths", () => {
    for (const argv of [
      ["status", "--study", STUDY],
      ["start", "--study", STUDY, "--entry", "harness/checks/run-all.ts"],
      ["start", "--study", "../outside.json"],
      ["start", "--study", "a;reboot.json"],
    ]) {
      const { exec, calls } = recorder();
      const deps = launcherDeps(exec);
      assert.equal(runLauncher(argv, deps), 2, argv.join(" "));
      assert.deepEqual(calls, []);
    }
  });

  test("the startup script refuses a study with a flag the manifest owns", () => {
    const base = { runId: RUN_ID, condition: "cr-effort-claude-opus-5.5", seed: "7", bucket: BUCKET_NAME, machineType: "e2-standard-4" };
    assert.throws(() => renderStartupScript({ ...base, study: STUDY, models: "claude-opus-5-5" }), /invalid study/);
    assert.throws(() => renderStartupScript({ ...base, study: "../x.json" }), /invalid study/);
    assert.equal(renderStartupScript({ ...base, study: null }), renderStartupScript(base));
  });

  test("vm-run.ts passes --study to run-batch in place of --condition and --seed and reads the manifest's keys", () => {
    const work = tempDir();
    const shmDir = tempDir();
    const { exec, calls } = recorder((argv) => {
      if (has(argv, "access", "--secret=cr-anthropic-api-key")) return { ...OK, stdout: "fake-key" };
      if (has(argv, "access", "--secret=cr-vault-deploy-key")) return { ...OK, stdout: "fake-deploy-key\n" };
      if (has(argv, "access")) return { code: 1, stdout: "", stderr: "NOT_FOUND" };
      if (argv[0] === "df") return { ...OK, stdout: "Used\n12500000000\n" };
      return undefined;
    });
    const deps: VmDeps = {
      exec,
      log: () => {},
      now: () => FIXED_NOW,
      shmDir,
      codeDir: tempDir(),
      nodePath: "/node",
      scriptPath: "/code/harness/gcp/vm-run.ts",
    };
    const params = { runId: RUN_ID, condition: "cr-effort-claude-opus-5.5", bucket: BUCKET_NAME, work, seed: "", vmType: "e2-standard-4", study: STUDY };
    assert.equal(runVm(params, deps), 0);
    const batchArgv = calls.find((argv) => argv.includes("harness/smoke/run-batch.ts")) as string[];
    assert.deepEqual(batchArgv.slice(1, 6), ["harness/smoke/run-batch.ts", "--run-id", RUN_ID, "--study", STUDY]);
    assert.ok(!batchArgv.includes("--condition"));
    assert.ok(!batchArgv.includes("--seed"));
    assert.ok(calls.some((argv) => has(argv, "access", "--secret=cr-anthropic-api-key")));
  });
});
