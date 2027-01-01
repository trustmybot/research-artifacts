import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { parseCsv } from "../../../../harness/analysis/data.ts";
import { MODELS, RUNGS } from "./svg.ts";

const ARTIFACT = join(import.meta.dirname, "..");
const REPO_ROOT = join(ARTIFACT, "..", "..", "..");

const VARIANTS = {
  corrected: { role: "primary", labels: "corrected (label column)", malformed_as: "reject" },
  filed: { role: "sensitivity", labels: "as filed (original_label column)", malformed_as: "reject" },
  "malformed-accept": { role: "sensitivity", labels: "corrected (label column)", malformed_as: "accept" },
} as const;
type Variant = keyof typeof VARIANTS;
const PRIMARY: Variant = "corrected";

type Json = Record<string, any>;
export type Paths = { hypotheses: string; explore: string; newRuns: string; laneB: string };

export const DEFAULT_PATHS: Paths = {
  hypotheses: join(ARTIFACT, "outputs", "hypotheses"),
  explore: join(ARTIFACT, "outputs", "explore.json"),
  newRuns: join(ARTIFACT, "outputs", "new-runs.json"),
  laneB: join(ARTIFACT, "data", "findings-vs-verdict.csv"),
};

const repoPath = (path: string) => relative(REPO_ROOT, path).split("\\").join("/");
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const hypothesesPath = (dir: string, variant: Variant) => join(dir, variant, "results.json");

function cellsFrom(explore: Json, primary: Json): Json {
  const cells: Json = {};
  for (const [model] of MODELS) {
    for (const rung of RUNGS) {
      const id = `${model}_${rung}`;
      const ladder = explore.ladder?.[model]?.rungs?.[rung];
      const cost = explore.cost?.by_model?.[model]?.rungs?.[rung];
      if (!ladder || !cost) throw new Error(`explore.json has no ladder or cost for ${id}`);
      const missRate = primary.metrics.miss_rate[id];
      const falseAlarmRate = primary.exploratory.metrics.false_alarm_rate[id];
      if (missRate.k !== ladder.missed || missRate.n !== ladder.wrong || falseAlarmRate.k !== ladder.false_alarms || falseAlarmRate.n !== ladder.correct) {
        throw new Error(`${id}: explore.json counts ${ladder.missed}/${ladder.wrong} missed, ${ladder.false_alarms}/${ladder.correct} false alarms; ` +
          `hypotheses/${PRIMARY} counts ${missRate.k}/${missRate.n}, ${falseAlarmRate.k}/${falseAlarmRate.n}`);
      }
      cells[id] = {
        model, rung,
        wrong: ladder.wrong, correct: ladder.correct, caught: ladder.caught, missed: ladder.missed,
        false_alarms: ladder.false_alarms, malformed: ladder.malformed,
        catch: ladder.catch, miss: ladder.miss, false_alarm: ladder.false_alarm,
        balanced_agreement: ladder.balanced_agreement, j: ladder.j,
        cost_per_review: { unit: explore.cost.unit, reviews: cost.reviews, mean: cost.mean, geometric_mean: cost.geometric_mean },
      };
    }
  }
  return cells;
}

function hypothesisEntry(h: Json, holm: Json): Json {
  const adjusted = holm[h.family]?.[h.id];
  if (!adjusted) throw new Error(`${h.id}: no Holm entry in family ${h.family}`);
  const effect = h.test === "mcnemar"
    ? { estimate_of: `paired difference in ${h.metric}, ${h.contrast[0]} minus ${h.contrast[1]}`, interval_method: "Tango score", ci: h.tango_95 }
    : { estimate_of: `Youden J of ${h.cell}`, interval_method: "Newcombe method 10", ci: h.newcombe_95 };
  return {
    claim: h.claim, family: h.family, test: h.test, sided: h.sided, alpha: h.alpha,
    ...(h.contrast ? { contrast: h.contrast } : { cell: h.cell }),
    n: h.n,
    estimate_of: effect.estimate_of,
    estimate: effect.ci.estimate,
    interval_95: { method: effect.interval_method, lower: effect.ci.lower, upper: effect.ci.upper },
    p: h.p, holm_p: adjusted.adjusted_p, holm_threshold: adjusted.threshold, reject: adjusted.reject,
  };
}

function hypothesesFor(variant: Variant, results: Json): Json {
  const tests = Object.fromEntries(Object.values(results.hypotheses as Json).map((h: Json) => [h.id, hypothesisEntry(h, results.holm)]));
  const anyCell = Object.values(results.metrics.miss_rate as Json)[0];
  const anyYouden = Object.values(results.hypotheses as Json).find((h: Json) => h.test === "youden_above_zero");
  return {
    ...VARIANTS[variant],
    study: results.study,
    wrong: anyCell.n,
    correct: anyYouden ? anyYouden.correct : null,
    rejected: Object.keys(tests).filter((id) => tests[id].reject),
    tests,
  };
}

function mirrorRuleCases(variants: Record<Variant, Json>): string[] {
  return Object.entries(variants).flatMap(([variant, results]) =>
    Object.values(results.hypotheses as Json).filter((h: Json) => h.test === "youden_above_zero" && h.j <= 0).map((h: Json) => `${variant}/${h.id}`));
}

function deviations(variants: Record<Variant, Json>): Json[] {
  const mirrored = mirrorRuleCases(variants);
  return [
    {
      id: "malformed_coding",
      departs_from: "osf/cr-tests-claude-5.5/filing.md (Unusable reviews)",
      filed: "an unusable review is scored as pass (not caught, no alarm) in the primary analysis and dropped in a sensitivity analysis",
      applied: "a malformed or missing verdict counts as a rejection in the primary analysis and as an acceptance in the malformed-accept variant; no review is dropped",
      reason: `one cross-study rule for both filings, the one osf/cr-repo-claude-5.5/filing.md filed, so all three rungs share one coding`,
    },
    {
      id: "corrected_labels",
      departs_from: "osf/cr-repo-claude-5.5/filing.md and osf/cr-tests-claude-5.5/filing.md (60 wrong and 30 correct patches)",
      filed: `the filed labels, ${variants.filed.hypotheses.repo_h2_opus.wrong} wrong and ${variants.filed.hypotheses.repo_h2_opus.correct} correct`,
      applied: `the corrected labels, ${variants.corrected.hypotheses.repo_h2_opus.wrong} wrong and ${variants.corrected.hypotheses.repo_h2_opus.correct} correct, are primary; the filed labels are the filed variant`,
      reason: "LABELS.md: every study that scores reviews of these patches uses the corrected label column and reports the original labels only next to it",
    },
    {
      id: "h2_p_by_interval_inversion",
      departs_from: "osf/cr-repo-claude-5.5/filing.md (H2)",
      filed: "H2 holds when the Newcombe method-10 95% interval for Youden J has a lower bound above 0, an interval criterion with no p",
      applied: "the p that Holm ranks is the one-sided level at which that interval's lower bound reaches 0",
      reason: "Holm needs a p for each hypothesis in the family; before adjustment, p is below .025 exactly when the filed 95% interval's lower bound is above 0",
    },
    {
      id: "h2_mirror_rule",
      departs_from: "osf/cr-repo-claude-5.5/filing.md (H2)",
      filed: "no p is defined for H2",
      applied: "for J at or below 0 the p is 1 minus the level at which the upper bound reaches 0, and 0.5 at J = 0",
      reason: "no level below .5 puts the lower bound above 0 when J is at or below 0",
      affects: mirrored,
      note: mirrored.length === 0 ? "affects no filed result: every H2 J is above 0 in every variant" : `affects ${mirrored.join(", ")}`,
    },
    {
      id: "cross_model_j_interval",
      departs_from: "osf/cr-tests-claude-5.5/filing.md (Exploratory analysis)",
      filed: "Haiku 5.5 against Opus 5.5 with a Tango CI on the difference in J",
      applied: "the paired Haiku minus Opus difference in J has a Newcombe paired interval per label stratum, combined by MOVER",
      reason: "J is a difference of two proportions on different patch strata, which the Tango score interval does not cover",
    },
    {
      id: "vm_zone",
      departs_from: "osf/cr-repo-claude-5.5/filing.md and osf/cr-tests-claude-5.5/filing.md (no VM zone is filed)",
      filed: "no VM zone is filed, and the 11-08 rung batches' zone was not recorded",
      applied: "the swap-in and flip-rate batches ran in us-east1-b (read_only) and us-central1-a (tests), recorded in data/batches.csv vm_zone; the 11-08 batches are unrecorded there",
      reason: "the global quota of 12 CPUs fit 3 VMs, so the read-only lane ran in another region; the zone affects wall time only, not the model API or the verdicts",
    },
  ];
}

function laneB(path: string): Json {
  const rows = parseCsv(readFileSync(path, "utf8"), repoPath(path));
  return { path: repoPath(path), rows: rows.length, columns: rows.length ? Object.keys(rows[0]) : [] };
}

export function paperResults(paths: Paths = DEFAULT_PATHS): Json {
  const inputs = [
    ...Object.keys(VARIANTS).map((v) => hypothesesPath(paths.hypotheses, v as Variant)),
    paths.explore,
    paths.newRuns,
    ...(existsSync(paths.laneB) ? [paths.laneB] : []),
  ];
  const generatedFrom = Object.fromEntries(inputs.map((p) => [repoPath(p), sha256(readFileSync(p))]));
  const variants = Object.fromEntries(Object.keys(VARIANTS).map((v) => [v, JSON.parse(readFileSync(hypothesesPath(paths.hypotheses, v as Variant), "utf8"))])) as Record<Variant, Json>;
  const explore = JSON.parse(readFileSync(paths.explore, "utf8"));
  const newRuns = JSON.parse(readFileSync(paths.newRuns, "utf8"));
  const hasLaneB = existsSync(paths.laneB);
  const laneBPending = {
    analysis: "findings versus verdict",
    filed_in: "not filed",
    reason: `${repoPath(paths.laneB)} is missing`,
  };
  return {
    generated_from: generatedFrom,
    method: {
      primary_variant: PRIMARY,
      variants: Object.fromEntries(Object.entries(VARIANTS).map(([v, d]) => [v, { ...d, study: variants[v as Variant].study, study_sha256: variants[v as Variant].study_sha256 }])),
      cells: "From explore.json's ladder and cost on the primary variant: Wilson 95% intervals for catch, miss and false alarm, Newcombe method 10 for J, balanced agreement = (1 + J) / 2 with J's interval",
      hypotheses: "From each variant's harness/analysis results.json: McNemar hypotheses report the paired difference with its Tango score interval, H2 reports J with its Newcombe method-10 interval; Holm within each filed family at one-sided alpha .025",
      sonnet: explore.method.models.sonnet.note,
      seed: variants[PRIMARY].seed,
      resamples: variants[PRIMARY].resamples,
    },
    cells: cellsFrom(explore, variants[PRIMARY]),
    hypotheses: Object.fromEntries(Object.keys(VARIANTS).map((v) => [v, hypothesesFor(v as Variant, variants[v as Variant])])),
    exploratory: explore,
    new_runs: newRuns,
    deviations: deviations(variants),
    not_done: [...explore.not_done, ...newRuns.not_done, ...(hasLaneB ? [] : [laneBPending])],
    ...(hasLaneB ? { lane_b: laneB(paths.laneB) } : {}),
  };
}

export const resultsJson = (results: Json) => JSON.stringify(results, null, 2) + "\n";

if (import.meta.main) {
  const { values } = parseArgs({ options: { hypotheses: { type: "string" }, explore: { type: "string" }, "new-runs": { type: "string" }, "lane-b": { type: "string" }, out: { type: "string" } } });
  const paths: Paths = {
    hypotheses: values.hypotheses ?? DEFAULT_PATHS.hypotheses,
    explore: values.explore ?? DEFAULT_PATHS.explore,
    newRuns: values["new-runs"] ?? DEFAULT_PATHS.newRuns,
    laneB: values["lane-b"] ?? DEFAULT_PATHS.laneB,
  };
  const out = values.out ?? join(ARTIFACT, "outputs", "results.json");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, resultsJson(paperResults(paths)));
}
