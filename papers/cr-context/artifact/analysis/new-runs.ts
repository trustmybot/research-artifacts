import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseCsv, patchId, type Row } from "../../../../harness/analysis/data.ts";
import { mcnemarTwoSided, wilson } from "../../../../harness/analysis/stats.ts";
import { SCHEMES, interval, ladder, loadPatches, pairedRejects, r4, rejects, type Patch } from "./explore.ts";
import { MODELS, RUNGS, type Model, type Rung } from "./svg.ts";

const ARTIFACT = join(import.meta.dirname, "..");
const REPO_ROOT = join(ARTIFACT, "..", "..", "..");
const CR_EFFORT_DATA = join(REPO_ROOT, "papers", "cr-effort", "claude", "5.5", "data");
const PRIMARY = SCHEMES[0];
const SWAP_LABEL_SET = "sensitivity";
const REFERENCE = { model: "claude-opus-5-5", effort: "high", label: "tests_spec (Opus high, cr-effort)" } as const;
const NOISE_RUNG_MODEL: Model = "haiku";

type Json = Record<string, any>;
type PatchRef = { instance_id: string; agent_id: string };
type Replacement = { dropped: PatchRef; replacement: PatchRef };
type Runs = { patch: Patch; runs: Row[] };
type FlipCell = { label: string; model: Model; rung: Rung; source: string; runs: Runs[] };

export type NewRunsPaths = { data: string; effortResults: string; swapReviews: string; draw: string; hypotheses: string };
export type NewRunsInputs = {
  generatedFrom: Record<string, string>;
  patches: Patch[];
  labels: Row[];
  newRuns: Row[];
  effortResults: Row[];
  swapReviews: Row[];
  replacements: Replacement[];
  hypotheses: Json;
};

export const DEFAULT_PATHS: NewRunsPaths = {
  data: join(ARTIFACT, "data"),
  effortResults: join(CR_EFFORT_DATA, "results.csv"),
  swapReviews: join(CR_EFFORT_DATA, "label-check-sensitivity-reviews.csv"),
  draw: join(REPO_ROOT, "harness", "checks", "main-draw.json"),
  hypotheses: join(ARTIFACT, "outputs", "hypotheses", "corrected", "results.json"),
};

const repoPath = (path: string) => relative(REPO_ROOT, path).split("\\").join("/");
const shortModel = (model: string) => model.replace(/^claude-/, "").replace(/-5-5$/, "") as Model;
const isWrong = (p: Patch) => p.labels[PRIMARY.label_column] === "wrong";
const verdictOf = (r: Row) => r.verdict || "malformed";
const share = (k: number, n: number) => ({ k, n, ...interval(wilson(k, n)) });

export function readInputs(paths: NewRunsPaths = DEFAULT_PATHS): NewRunsInputs {
  const files = {
    labels: join(paths.data, "labels.csv"),
    results: join(paths.data, "results.csv"),
    baseline: join(paths.data, "baseline.csv"),
    newRuns: join(paths.data, "new-runs.csv"),
    effortResults: paths.effortResults,
    swapReviews: paths.swapReviews,
    draw: paths.draw,
    hypotheses: paths.hypotheses,
  };
  const bytes = Object.fromEntries(Object.entries(files).map(([k, p]) => [k, readFileSync(p)])) as Record<keyof typeof files, Buffer>;
  const csv = (k: keyof typeof files) => parseCsv(bytes[k].toString("utf8"), repoPath(files[k]));
  return {
    generatedFrom: Object.fromEntries(Object.entries(files).map(([k, p]) => [repoPath(p), createHash("sha256").update(bytes[k as keyof typeof files]).digest("hex")])),
    patches: loadPatches(paths.data),
    labels: csv("labels"),
    newRuns: csv("newRuns"),
    effortResults: csv("effortResults"),
    swapReviews: csv("swapReviews"),
    replacements: JSON.parse(bytes.draw.toString("utf8")).replacements,
    hypotheses: JSON.parse(bytes.hypotheses.toString("utf8")).hypotheses,
  };
}

// Repeat 1 of a patch comes from repeatOne; later repeats are the rows of `later`, numbered by their `repeat` column from 2.
function collectRuns(patches: Patch[], repeatOne: (p: Patch) => Row, later: Row[], cell: string): Runs[] {
  const byPatch = new Map<string, Row[]>();
  for (const r of later) byPatch.set(patchId(r), [...(byPatch.get(patchId(r)) ?? []), r]);
  const runs = patches.filter((p) => byPatch.has(p.id)).map((patch) => {
    const extra = byPatch.get(patch.id)!.sort((x, y) => Number(x.repeat) - Number(y.repeat));
    extra.forEach((r, i) => { if (Number(r.repeat) !== i + 2) throw new Error(`${cell}: ${patch.id} has repeat ${r.repeat} where ${i + 2} was expected`); });
    return { patch, runs: [repeatOne(patch), ...extra] };
  });
  const orphans = [...byPatch.keys()].filter((id) => !patches.some((p) => p.id === id));
  if (orphans.length) throw new Error(`${cell}: repeats of patches with no main label: ${orphans.join(", ")}`);
  if (new Set(runs.map((r) => r.runs.length)).size > 1) throw new Error(`${cell}: patches have different numbers of runs`);
  return runs;
}

function flipCells(inputs: NewRunsInputs): Record<string, FlipCell> {
  const flipRows = inputs.newRuns.filter((r) => r.part === "flip_rate");
  const cells: Record<string, FlipCell> = {};
  for (const [model] of MODELS) {
    for (const rung of RUNGS.filter((r) => r !== "tests_spec")) {
      const later = flipRows.filter((r) => shortModel(r.model) === model && r.rung === rung);
      if (!later.length) continue;
      const id = `${model}_${rung}`;
      cells[id] = { label: id, model, rung, source: "repeat 1 from results.csv, later repeats from new-runs.csv flip_rate", runs: collectRuns(inputs.patches, (p) => p.rows[model][rung], later, id) };
    }
  }
  const reference = inputs.effortResults.filter((r) => r.model === REFERENCE.model && r.effort === REFERENCE.effort);
  const referenceMain = new Map(reference.filter((r) => r.study_part === "main").map((r) => [patchId(r), r]));
  const referenceRepeats = reference.filter((r) => r.study_part === "repeat").map((r) => ({ ...r, repeat: "2" }));
  const id = `${shortModel(REFERENCE.model)}_tests_spec_${REFERENCE.effort}`;
  cells[id] = {
    label: REFERENCE.label, model: shortModel(REFERENCE.model), rung: "tests_spec",
    source: "cr-effort results.csv, study_part main (repeat 1) and repeat (repeat 2)",
    runs: collectRuns(inputs.patches, (p) => {
      const row = referenceMain.get(p.id);
      if (!row) throw new Error(`${id}: no study_part main review of ${p.id}`);
      return row;
    }, referenceRepeats, id),
  };
  return cells;
}

const unstable = (runs: Runs[]) => runs.filter((r) => new Set(r.runs.map((row) => rejects(row, PRIMARY))).size > 1).length;

function flipEntry(cell: FlipCell): Json {
  const efforts = [...new Set(cell.runs.flatMap((r) => r.runs.map((row) => row.effort)))];
  if (efforts.length !== 1) throw new Error(`${cell.label}: efforts ${efforts.join(", ")}`);
  const byLabel = (label: "wrong" | "correct") => {
    const runs = cell.runs.filter((r) => r.patch.labels[PRIMARY.label_column] === label);
    return { patches: runs.length, unstable: share(unstable(runs), runs.length) };
  };
  const flips12 = cell.runs.filter((r) => rejects(r.runs[0], PRIMARY) !== rejects(r.runs[1], PRIMARY)).length;
  return {
    label: cell.label, model: cell.model, rung: cell.rung, effort: efforts[0], source: cell.source,
    patches: cell.runs.length,
    runs_per_patch: cell.runs[0].runs.length,
    unstable: share(unstable(cell.runs), cell.runs.length),
    by_label: { wrong: byLabel("wrong"), correct: byLabel("correct") },
    repeat_1_vs_2: share(flips12, cell.runs.length),
  };
}

type Side = { cell: string; runs: (p: Patch) => Row[] };

const majorityRow = (runs: Row[]): Row => ({ verdict: runs.filter((r) => rejects(r, PRIMARY)).length * 2 > runs.length ? "fail" : "pass" });

function discordance(wrong: Patch[], first: (p: Patch) => Row, second: (p: Patch) => Row) {
  const t = pairedRejects(wrong, first, second, PRIMARY);
  return { first_only_catches: t.b, second_only_catches: t.c, discordant: t.b + t.c, exact_p: r4(mcnemarTwoSided(t.b, t.c).exact_p) };
}

function contrast(wrong: Patch[], first: Side, second: Side, published: string, note: string): Json {
  const repeatsOf = (side: Side) => side.runs(wrong[0]).length;
  const pairings = Array.from({ length: repeatsOf(first) }, (_, i) => Array.from({ length: repeatsOf(second) }, (__, j) => ({
    first_repeat: i + 1, second_repeat: j + 1, ...discordance(wrong, (p) => first.runs(p)[i], (p) => second.runs(p)[j]),
  }))).flat();
  return {
    first: first.cell, second: second.cell, published, note,
    first_repeats: repeatsOf(first), second_repeats: repeatsOf(second),
    repeat_1: discordance(wrong, (p) => first.runs(p)[0], (p) => second.runs(p)[0]),
    pairings,
    majority: discordance(wrong, (p) => majorityRow(first.runs(p)), (p) => majorityRow(second.runs(p))),
  };
}

function noiseFloor(patches: Patch[], cells: Record<string, FlipCell>): Json {
  const wrong = patches.filter(isWrong);
  const repeated = (id: string): Side => {
    const byPatch = new Map(cells[id].runs.map((r) => [r.patch.id, r.runs]));
    if (byPatch.size !== patches.length) throw new Error(`${id}: ${byPatch.size} patches have repeats, the noise floor needs all ${patches.length}`);
    return { cell: id, runs: (p) => byPatch.get(p.id)! };
  };
  const single = (model: Model, rung: Rung): Side => ({ cell: `${model}_${rung}`, runs: (p) => [p.rows[model][rung]] });
  const m = NOISE_RUNG_MODEL;
  const readOnly = repeated(`${m}_read_only`), tests = repeated(`${m}_tests`);
  const withinRung = (side: Side) => {
    const n = side.runs(wrong[0]).length;
    return Array.from({ length: n }, (_, i) => Array.from({ length: n - i - 1 }, (__, k) => ({
      first_repeat: i + 1, second_repeat: i + k + 2, ...discordance(wrong, (p) => side.runs(p)[i], (p) => side.runs(p)[i + k + 1]),
    }))).flat();
  };
  return {
    patches: "the wrong patches of the main label set",
    wrong: wrong.length,
    orientation: "first_only_catches counts the wrong patches only the first condition rejects; exact_p is the exact two-sided McNemar p on the two discordant counts",
    majority: "the verdict at least 2 of a side's runs give; a side with one run is that run",
    contrasts: {
      h4_haiku_tests_vs_read_only: contrast(wrong, tests, readOnly, "as tests_h4 of the corrected hypotheses", "both sides have 3 Haiku runs"),
      haiku_vs_opus_tests: contrast(wrong, tests, single("opus", "tests"), "as the exploratory cross_model haiku_vs_opus tests contrast",
        "the Opus side uses repeat 1 only: Opus has repeats for 20 patches, not for all the wrong patches"),
      h3_haiku_tests_vs_tests_spec: contrast(wrong, tests, single(m, "tests_spec"), "as tests_h3 of the corrected hypotheses",
        "the tests_spec side uses repeat 1 only: no Haiku tests_spec review has a repeat"),
    },
    within_rung: { read_only: withinRung(readOnly), tests: withinRung(tests) },
  };
}

function swapIn(inputs: NewRunsInputs): Json {
  const swapLabels = new Map(inputs.labels.filter((l) => l.set === SWAP_LABEL_SET).map((l) => [patchId(l), l]));
  const swaps = inputs.replacements.filter((r) => swapLabels.has(patchId(r.dropped)));
  if (swaps.length !== swapLabels.size) throw new Error(`main-draw.json replaces ${swaps.length} of the ${swapLabels.size} ${SWAP_LABEL_SET} patches`);
  const swapRuns = inputs.newRuns.filter((r) => r.part === "swap_in");
  const byId = new Map(inputs.patches.map((p) => [p.id, p]));
  const swappedIn = new Map<string, Patch>();
  for (const s of swaps) {
    const id = patchId(s.dropped), outId = patchId(s.replacement);
    const replaced = byId.get(outId);
    if (!replaced) throw new Error(`${outId}, replaced by ${id}, is not in the main label set`);
    const label = swapLabels.get(id)!;
    const rowFor = (model: Model, rung: Rung): Row => {
      const effort = replaced.rows[model].tests_spec.effort;
      const found = rung === "tests_spec"
        ? inputs.swapReviews.filter((r) => patchId(r) === id && r.model === model && r.effort === effort)
        : swapRuns.filter((r) => patchId(r) === id && shortModel(r.model) === model && r.rung === rung);
      if (found.length !== 1) throw new Error(`${id}: ${found.length} ${model} ${rung} reviews, expected 1`);
      return found[0];
    };
    swappedIn.set(outId, {
      id, instance_id: s.dropped.instance_id, agent_id: s.dropped.agent_id,
      labels: { label: label.label as "wrong" | "correct", original_label: label.original_label as "wrong" | "correct" },
      rows: Object.fromEntries(MODELS.map(([m]) => [m, Object.fromEntries(RUNGS.map((rung) => [rung, rowFor(m, rung)]))])) as Patch["rows"],
    });
  }
  const swapped = inputs.patches.map((p) => swappedIn.get(p.id) ?? p);
  const published = ladder(inputs.patches, PRIMARY), recomputed = ladder(swapped, PRIMARY);
  const cells = Object.fromEntries(MODELS.flatMap(([m]) => RUNGS.map((rung) => {
    const c = recomputed[m].rungs[rung], was = published[m].rungs[rung];
    const j = (x: typeof c) => x.caught / x.wrong - x.false_alarms / x.correct;
    return [`${m}_${rung}`, {
      model: m, rung, wrong: c.wrong, correct: c.correct, caught: c.caught, missed: c.missed, false_alarms: c.false_alarms, malformed: c.malformed,
      miss: c.miss, false_alarm: c.false_alarm, j: c.j,
      delta_vs_published: {
        miss: r4(c.missed / c.wrong - was.missed / was.wrong),
        false_alarm: r4(c.false_alarms / c.correct - was.false_alarms / was.correct),
        j: r4(j(c) - j(was)),
      },
    }];
  })));
  return {
    swaps: swaps.map((s) => {
      const out = byId.get(patchId(s.replacement))!, inn = swappedIn.get(out.id)!;
      return {
        swapped_in: inn.id, label: inn.labels[PRIMARY.label_column], in_place_of: out.id, replaced_label: out.labels[PRIMARY.label_column],
        verdicts: Object.fromEntries(MODELS.flatMap(([m]) => RUNGS.map((rung) => [`${m}_${rung}`, { swapped_in: verdictOf(inn.rows[m][rung]), replaced: verdictOf(out.rows[m][rung]) }]))),
      };
    }),
    cells,
    hypotheses: Object.fromEntries(Object.values(inputs.hypotheses as Json).map((h: Json) => [h.id, hypothesisEstimate(h, swapped, recomputed)])),
  };
}

const cellParts = (id: string) => {
  const [model, ...rung] = id.split("_");
  return { model: model as Model, rung: rung.join("_") as Rung };
};

function hypothesisEstimate(h: Json, swapped: Patch[], cells: ReturnType<typeof ladder>): Json {
  if (h.test === "youden_above_zero") {
    const { model, rung } = cellParts(h.cell);
    const c = cells[model].rungs[rung];
    const j = c.caught / c.wrong - c.false_alarms / c.correct;
    return { test: h.test, cell: h.cell, estimate_of: `Youden J of ${h.cell}`, published: r4(h.j), swap_in: r4(j), delta: r4(j - h.j) };
  }
  if (h.test !== "mcnemar" || h.metric !== "miss_rate") throw new Error(`${h.id}: no swap-in estimate for test ${h.test} on ${h.metric}`);
  const [first, second] = h.contrast.map(cellParts);
  const wrong = swapped.filter(isWrong);
  const t = pairedRejects(wrong, (p) => p.rows[first.model][first.rung], (p) => p.rows[second.model][second.rung], PRIMARY);
  const difference = (t.c - t.b) / wrong.length;
  return {
    test: h.test, contrast: h.contrast, estimate_of: `paired difference in miss_rate, ${h.contrast[0]} minus ${h.contrast[1]}`,
    first_only_misses: t.c, second_only_misses: t.b, published: r4(h.difference), swap_in: r4(difference), delta: r4(difference - h.difference),
  };
}

const NOT_DONE = [
  {
    analysis: "flip rate of the Haiku tests_spec cell",
    filed_in: "not filed (a planned repeat study of Haiku 5.5 high against Opus 5.5 medium)",
    reason: "the planned Haiku repeat study cr-effort-claude-haiku-5.5-equiv never ran, so no Haiku tests_spec review has a repeat; the only tests_spec repeats are cr-effort's Opus high reviews, reported as the reference cell of new_runs.flip_rate",
  },
];

export function newRuns(inputs: NewRunsInputs): Json {
  const cells = flipCells(inputs);
  return {
    generated_from: inputs.generatedFrom,
    method: {
      status: "Exploratory and descriptive: no Holm correction, and no filed hypothesis result changes",
      labels: `the ${PRIMARY.label_column} column of labels.csv: the main set for the 90 patches, the ${SWAP_LABEL_SET} set for the swapped-in patches`,
      malformed_as: PRIMARY.malformed_as,
      repeats: "Repeat 1 of a patch, model and rung is its results.csv review and repeats 2 and 3 are its new-runs.csv flip_rate reviews; the tests_spec reference cell pairs cr-effort's Opus high main review (repeat 1) with its repeat review (repeat 2)",
      flip: "A patch is unstable when its runs do not all give the same reject flag; repeat_1_vs_2 compares the first two runs only, so every cell compares like for like",
      intervals: "Wilson 95% for shares; swap-in cells as in results.cells",
      swap_pairing: "harness/checks/main-draw.json replacements whose dropped patch is in the sensitivity label set",
      swap_tests_spec: "cr-effort label-check-sensitivity-reviews.csv at each model's tests_spec effort in baseline.csv",
    },
    flip_rate: { cells: Object.fromEntries(Object.entries(cells).map(([id, c]) => [id, flipEntry(c)])) },
    noise_floor: noiseFloor(inputs.patches, cells),
    swap_in: swapIn(inputs),
    not_done: NOT_DONE,
  };
}

export const newRunsJson = (results: Json) => JSON.stringify(results, null, 2) + "\n";

if (import.meta.main) writeFileSync(join(ARTIFACT, "outputs", "new-runs.json"), newRunsJson(newRuns(readInputs())));
