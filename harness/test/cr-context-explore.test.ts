import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

import { bcaMean, mulberry32 } from "../analysis/stats.ts";
import { bca, explore } from "../../papers/cr-context/artifact/analysis/explore.ts";

const PAPERS = join(import.meta.dirname, "..", "..", "papers");
const DATA = join(PAPERS, "cr-context", "artifact", "data");
const MEMORY = join(PAPERS, "cr-effort", "claude", "5.5", "data", "memory-coding.csv");
const sumOf = (counts: Record<string, number>) => Object.values(counts).reduce((s, x) => s + x, 0);

describe("cr-context explore", () => {
  test("generic BCa on a mean reproduces bcaMean", () => {
    const random = mulberry32(7);
    const values = Array.from({ length: 40 }, () => Math.log(0.01 + random()));
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    const generic = bca(values, mean, 2000, 20261106);
    const reference = bcaMean(values, 2000, 20261106);
    for (const key of ["estimate", "lower", "upper", "z0", "acceleration"] as const) {
      assert.ok(Math.abs(generic[key] - reference[key]) < 1e-12, `${key}: ${generic[key]} vs ${reference[key]}`);
    }
  });

  const report = explore(DATA, MEMORY);

  test("the 8 transition patterns sum to the 90 patches per model", () => {
    for (const [model, block] of Object.entries(report.transitions.by_model)) {
      assert.equal(Object.keys(block.patterns.wrong).length, 8, model);
      assert.equal(sumOf(block.patterns.wrong) + sumOf(block.patterns.correct), 90, model);
    }
  });

  test("Opus misses 23 of 51 wrong patches on tests_spec, as the baseline audit counts", () => {
    const audit = JSON.parse(readFileSync(join(PAPERS, "cr-context", "artifact", "outputs", "baseline-audit.json"), "utf8"));
    const opus = audit.baseline_cells.find((c: { model: string }) => c.model === "opus");
    assert.deepEqual({ k: report.ladder.opus.rungs.tests_spec.missed, n: report.ladder.opus.rungs.tests_spec.wrong }, opus.miss);
    assert.deepEqual(opus.miss, { k: 23, n: 51 });
  });

  test("memory coding matches every Opus tests_spec review", () => {
    assert.deepEqual(report.memory.n, { all: 90, wrong: 51, correct: 39 });
  });
});
