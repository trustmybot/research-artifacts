import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

import { analyzeStudyFile, resultsJson } from "../analysis/analyze.ts";
import { REPO_ROOT } from "../sources.ts";

const ARTIFACT = "papers/cr-context/artifact";
const VARIANTS = ["corrected", "filed", "malformed-accept"] as const;
const FAMILIES = {
  "cr-repo-opus": ["repo_h1_opus", "repo_h2_opus"],
  "cr-repo-haiku": ["repo_h1_haiku", "repo_h2_haiku"],
  "cr-tests-opus": ["tests_h1", "tests_h2"],
  "cr-tests-haiku": ["tests_h3", "tests_h4"],
};
const MODEL_IDS: Record<string, string> = { opus: "claude-opus-5-5", sonnet: "claude-sonnet-5-5", haiku: "claude-haiku-5-5" };

type Json = Record<string, any>;

const read = (path: string) => readFileSync(join(REPO_ROOT, path), "utf8");
const readJson = (path: string): Json => JSON.parse(read(path));
const manifestPath = (variant: string) => `${ARTIFACT}/studies/${variant}.json`;
const outputPath = (variant: string) => `${ARTIFACT}/outputs/hypotheses/${variant}/results.json`;

describe("cr-context filed hypotheses", () => {
  for (const variant of VARIANTS) {
    test(`${variant}: the committed results.json is what analyze.ts writes from the manifest`, () => {
      assert.equal(read(outputPath(variant)), resultsJson(analyzeStudyFile(manifestPath(variant))));
    });
  }

  test("the three manifests differ only in id, label column and malformed coding", () => {
    const strip = (manifest: Json) => {
      const { id, analysis, ...rest } = manifest;
      const { data, outcome, ...analysisRest } = analysis;
      const { label_column, ...dataRest } = data;
      return { ...rest, analysis: { ...analysisRest, data: dataRest } };
    };
    const [corrected, filed, malformedAccept] = VARIANTS.map((variant) => readJson(manifestPath(variant)));
    assert.deepEqual(strip(filed), strip(corrected));
    assert.deepEqual(strip(malformedAccept), strip(corrected));
    assert.deepEqual(
      [corrected, filed, malformedAccept].map(({ analysis }) => [analysis.data.label_column, analysis.outcome.malformed_as]),
      [["label", "reject"], ["original_label", "reject"], ["label", "accept"]],
    );
  });

  test("corrected: each tests_spec cell's miss count equals the baseline audit's", () => {
    const audit = readJson(`${ARTIFACT}/outputs/baseline-audit.json`);
    const missRate = readJson(outputPath("corrected")).metrics.miss_rate;
    for (const cell of audit.baseline_cells) {
      const { k, n } = missRate[`${cell.model}_tests_spec`];
      assert.deepEqual({ k, n }, cell.miss, cell.model);
    }
    assert.deepEqual(audit.baseline_cells.filter((cell: Json) => cell.model !== "sonnet").map((cell: Json) => cell.miss.k), [26, 28]);
  });

  test("corrected: the tests_spec cells read the baseline rows of their model", () => {
    const { cells } = readJson(manifestPath("corrected")).analysis;
    for (const [model, id] of Object.entries(MODEL_IDS)) assert.deepEqual(cells[`${model}_tests_spec`], { source: "baseline", where: { rung: "tests_spec", model: id } });
  });

  for (const variant of VARIANTS) {
    test(`${variant}: each Holm family holds exactly its two filed hypotheses at alpha .025`, () => {
      const results = readJson(outputPath(variant));
      assert.deepEqual(Object.fromEntries(Object.entries(results.holm).map(([family, members]) => [family, Object.keys(members as Json)])), FAMILIES);
      assert.deepEqual(Object.keys(results.hypotheses).sort(), Object.values(FAMILIES).flat().sort());
      for (const [family, ids] of Object.entries(FAMILIES)) {
        for (const id of ids) {
          assert.equal(results.hypotheses[id].family, family, id);
          assert.equal(results.hypotheses[id].alpha, 0.025, id);
          assert.equal(results.hypotheses[id].reject, results.holm[family][id].reject, id);
        }
      }
    });

    test(`${variant}: Sonnet's comparisons are contrasts, outside every family`, () => {
      const results = readJson(outputPath(variant));
      const sonnet = Object.entries(results.exploratory.contrasts as Json).filter(([, contrast]) => [contrast.cell, ...(contrast.contrast ?? [])].some((cell) => cell?.startsWith("sonnet_")));
      assert.ok(sonnet.length > 0);
      for (const [id, contrast] of sonnet) assert.equal(contrast.family, undefined, id);
      assert.ok(!JSON.stringify(results.hypotheses).includes("sonnet_"));
    });
  }
});
