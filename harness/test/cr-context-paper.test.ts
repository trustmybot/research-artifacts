import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import { REPO_ROOT } from "../sources.ts";
import { costAgreementFigure, flipRateFigure, ladderFigure, transitionsFigure } from "../../papers/cr-context/artifact/analysis/figures.ts";
import { newRuns, newRunsJson, readInputs } from "../../papers/cr-context/artifact/analysis/new-runs.ts";
import { DEFAULT_PATHS, paperResults, resultsJson } from "../../papers/cr-context/artifact/analysis/paper-results.ts";
import { TABLES } from "../../papers/cr-context/artifact/analysis/tables.ts";

const ARTIFACT = join(REPO_ROOT, "papers", "cr-context", "artifact");
const VARIANTS = ["corrected", "filed", "malformed-accept"];
const HYPOTHESES = ["repo_h1_opus", "repo_h2_opus", "repo_h1_haiku", "repo_h2_haiku", "tests_h1", "tests_h2", "tests_h3", "tests_h4"];
const INTERVAL_KEYS = ["catch", "miss", "false_alarm", "balanced_agreement", "j"];
const read = (path: string) => readFileSync(join(ARTIFACT, path), "utf8");

describe("cr-context paper results", () => {
  const results = paperResults();

  test("the committed results.json is what paper-results.ts writes", () => {
    assert.equal(read("outputs/results.json"), resultsJson(results));
  });

  test("generated_from hashes every input as it is on disk", () => {
    const paths = Object.keys(results.generated_from);
    assert.equal(paths.length, 6);
    assert.ok(paths.includes("papers/cr-context/artifact/outputs/new-runs.json"));
    for (const path of paths) {
      assert.equal(results.generated_from[path], createHash("sha256").update(readFileSync(join(REPO_ROOT, path))).digest("hex"), path);
    }
  });

  test("9 cells, each with counts, 95% intervals and cost per review", () => {
    assert.equal(Object.keys(results.cells).length, 9);
    for (const [id, cell] of Object.entries<any>(results.cells)) {
      assert.equal(cell.wrong + cell.correct, 90, id);
      assert.equal(cell.caught + cell.missed, cell.wrong, id);
      for (const key of INTERVAL_KEYS) assert.ok(cell[key].lower <= cell[key].estimate && cell[key].estimate <= cell[key].upper, `${id} ${key}`);
      assert.ok(cell.cost_per_review.geometric_mean > 0 && cell.cost_per_review.geometric_mean <= cell.cost_per_review.mean, id);
    }
  });

  for (const variant of VARIANTS) {
    test(`${variant}: 8 filed hypotheses and only repo_h2_opus and tests_h4 rejected after Holm`, () => {
      const block = results.hypotheses[variant];
      assert.deepEqual(Object.keys(block.tests), HYPOTHESES);
      for (const [id, h] of Object.entries<any>(block.tests)) {
        assert.ok(h.family && Number.isFinite(h.estimate) && h.interval_95.lower <= h.estimate && h.estimate <= h.interval_95.upper, id);
        assert.ok(h.p <= h.holm_p && h.holm_p <= 1, id);
      }
      assert.deepEqual(block.rejected, ["repo_h2_opus", "tests_h4"]);
    });
  }

  test("exploratory carries explore.json over unchanged", () => {
    assert.deepEqual(results.exploratory, JSON.parse(read("outputs/explore.json")));
  });

  test("deviations name the filing they depart from, and H2's inversion is marked unsure", () => {
    assert.deepEqual(results.deviations.map((d: any) => d.id), ["malformed_coding", "corrected_labels", "h2_p_by_interval_inversion", "h2_mirror_rule", "cross_model_j_interval", "vm_zone"]);
    for (const d of results.deviations) assert.match(d.departs_from, /^osf\/cr-(repo|tests)-claude-5\.5\/filing\.md/);
    assert.deepEqual(results.deviations[3].affects, []);
  });

  test("without the findings-vs-verdict CSV, not_done names it as pending; with it, lane_b summarises it", () => {
    assert.equal(results.lane_b.path, "papers/cr-context/artifact/data/findings-vs-verdict.csv");
    assert.ok(!results.not_done.some((d: any) => /findings-vs-verdict\.csv/.test(d.reason)));
    const dir = mkdtempSync(join(tmpdir(), "cr-context-lane-b-"));
    try {
      const withoutLaneB = paperResults({ ...DEFAULT_PATHS, laneB: join(dir, "absent.csv") });
      assert.equal(withoutLaneB.lane_b, undefined);
      assert.match(withoutLaneB.not_done.at(-1).reason, /absent\.csv is missing/);
      assert.equal(withoutLaneB.not_done.length, results.not_done.length + 1);
      assert.equal(Object.keys(withoutLaneB.generated_from).length, 5);
      const laneB = join(dir, "findings-vs-verdict.csv");
      writeFileSync(laneB, "run,verdict,findings\na,pass,0\nb,fail,2\n");
      const withLaneB = paperResults({ ...DEFAULT_PATHS, laneB });
      assert.deepEqual({ rows: withLaneB.lane_b.rows, columns: withLaneB.lane_b.columns }, { rows: 2, columns: ["run", "verdict", "findings"] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("the committed figures and supplement tables are what the scripts write from results.json", () => {
    const figures = { "fig1-ladder.svg": ladderFigure, "fig2-cost-agreement.svg": costAgreementFigure, "fig3-transitions.svg": transitionsFigure, "fig4-flip-rate.svg": flipRateFigure };
    for (const [name, render] of Object.entries(figures)) {
      const svg = render(results);
      assert.equal(read(`figures/${name}`), svg, name);
      assert.match(svg, /<title id="t">[^<]+<\/title>\n<desc id="d">[^<]+<\/desc>/, name);
    }
    for (const [name, render] of Object.entries(TABLES)) assert.equal(read(`outputs/supplement/${name}`), render(results), name);
    assert.ok("s6-new-runs.md" in TABLES);
  });
});

describe("cr-context new runs", () => {
  const computed = newRuns(readInputs());
  const results = paperResults();

  test("the committed new-runs.json is what new-runs.ts writes, and results.json carries it as new_runs", () => {
    assert.equal(read("outputs/new-runs.json"), newRunsJson(computed));
    assert.deepEqual(results.new_runs, JSON.parse(newRunsJson(computed)));
  });

  test("flip rate: 7 cells with repeats, each with unstable patches by label and the repeat 1 vs 2 flips", () => {
    const cells = computed.flip_rate.cells;
    assert.deepEqual(Object.keys(cells).sort(), ["haiku_read_only", "haiku_tests", "opus_read_only", "opus_tests", "opus_tests_spec_high", "sonnet_read_only", "sonnet_tests"]);
    assert.equal(cells.opus_tests_spec_high.label, "tests_spec (Opus high, cr-effort)");
    for (const [id, c] of Object.entries<any>(cells)) {
      const [patches, runs] = id.startsWith("haiku_") ? [90, 3] : [20, 2];
      assert.deepEqual([c.patches, c.runs_per_patch], [patches, runs], id);
      assert.equal(c.by_label.wrong.patches + c.by_label.correct.patches, c.patches, id);
      assert.equal(c.by_label.wrong.unstable.k + c.by_label.correct.unstable.k, c.unstable.k, id);
      assert.ok(c.repeat_1_vs_2.k <= c.unstable.k && c.repeat_1_vs_2.n === c.patches, id);
      for (const s of [c.unstable, c.repeat_1_vs_2]) assert.ok(s.lower <= s.estimate && s.estimate <= s.upper, id);
    }
  });

  test("noise floor: repeat 1 reproduces the published discordant counts", () => {
    const { contrasts, within_rung, wrong } = computed.noise_floor;
    assert.equal(wrong, results.cells.haiku_tests.wrong);
    const counts = (d: any) => [d.first_only_catches, d.second_only_catches];
    const filed = JSON.parse(read("outputs/hypotheses/corrected/results.json")).hypotheses;
    for (const [id, h] of [["h4_haiku_tests_vs_read_only", "tests_h4"], ["h3_haiku_tests_vs_tests_spec", "tests_h3"]]) {
      assert.deepEqual(counts(contrasts[id].repeat_1), [filed[h].c, filed[h].b], id);
      assert.equal(filed[h].n, wrong, id);
    }
    const published = results.exploratory.cross_model.haiku_vs_opus.tests.mcnemar_wrong;
    assert.deepEqual(counts(contrasts.haiku_vs_opus_tests.repeat_1), [published.haiku_only_catches, published.opus_only_catches]);
    assert.equal(contrasts.haiku_vs_opus_tests.repeat_1.exact_p, published.two_sided.exact_p);
    assert.deepEqual(contrasts.h4_haiku_tests_vs_read_only.pairings.length, 9);
    assert.deepEqual(contrasts.haiku_vs_opus_tests.pairings.length, 3);
    assert.deepEqual(contrasts.h3_haiku_tests_vs_tests_spec.pairings.length, 3);
    assert.match(contrasts.haiku_vs_opus_tests.note, /Opus side uses repeat 1/);
    assert.deepEqual([within_rung.read_only.length, within_rung.tests.length], [3, 3]);
  });

  test("swap-in: 9 cells of 90 patches, 3 swaps and the 8 filed hypotheses' point estimates", () => {
    const { cells, swaps, hypotheses } = computed.swap_in;
    assert.equal(Object.keys(cells).length, 9);
    for (const [id, c] of Object.entries<any>(cells)) {
      assert.equal(c.wrong + c.correct, 90, id);
      for (const key of ["miss", "false_alarm", "j"]) assert.ok(c[key].lower <= c[key].estimate && c[key].estimate <= c[key].upper, `${id} ${key}`);
    }
    assert.deepEqual(swaps.map((s: any) => [s.swapped_in.split("|")[0], s.in_place_of.split("|")[0]]),
      [["django__django-11964", "django__django-12858"], ["django__django-14017", "django__django-13964"], ["django__django-11206", "django__django-15930"]]);
    assert.deepEqual(Object.keys(hypotheses), HYPOTHESES);
    for (const [id, h] of Object.entries<any>(hypotheses)) assert.equal(h.published, Math.round(results.hypotheses.corrected.tests[id].estimate * 1e4) / 1e4, id);
  });

  test("not_done names the Haiku tests_spec flip rate", () => {
    assert.ok(results.not_done.some((d: any) => /Haiku tests_spec/.test(d.analysis) && /cr-effort-claude-haiku-5\.5-equiv/.test(d.reason)));
  });
});
