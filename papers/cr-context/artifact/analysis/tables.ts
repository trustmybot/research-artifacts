import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { MODELS, RUNGS } from "./svg.ts";

const ARTIFACT = join(import.meta.dirname, "..");

type Json = Record<string, any>;
type Interval = { estimate: number; lower: number; upper: number };

const cell = (s: unknown) => String(s).replace(/[\\|]/g, "\\$&").replace(/\n/g, " ");
const table = (header: string[], rows: unknown[][]) =>
  [`| ${header.join(" | ")} |`, `|${header.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");
const doc = (title: string, intro: string, body: string) => `# ${title}\n\n${intro}\n\n${body}\n`;
const f3 = (x: number) => x.toFixed(3);
const f4 = (x: number) => x.toFixed(4);
const ci = (i: Interval, f = f3) => `${f(i.estimate)} (${f(i.lower)} to ${f(i.upper)})`;
const pValue = (p: number) => (p < 0.0001 ? p.toExponential(2) : p.toFixed(4));
const modelName = (m: string) => MODELS.find(([id]) => id === m)![1];

export function cellsTable(results: Json): string {
  const rows = MODELS.flatMap(([m]) => RUNGS.map((r) => {
    const c = results.cells[`${m}_${r}`];
    return [modelName(m), r, c.wrong, c.correct, c.caught, c.false_alarms, c.malformed, ci(c.catch), ci(c.miss), ci(c.false_alarm), ci(c.balanced_agreement), ci(c.j),
      `$${f4(c.cost_per_review.mean)}`, `$${f4(c.cost_per_review.geometric_mean)}`];
  }));
  return doc("S1. Cells", `Each model on each context rung, ${results.method.primary_variant} variant, as estimate (95% interval). ${results.method.cells}.`,
    table(["Model", "Rung", "Wrong", "Correct", "Caught", "False alarms", "Malformed", "Catch", "Miss", "False alarm", "Balanced agreement", "J", "Mean cost", "Geometric-mean cost"], rows));
}

export function hypothesesTable(results: Json): string {
  const variants = Object.keys(results.hypotheses);
  const ids = Object.keys(results.hypotheses[results.method.primary_variant].tests);
  const rows = ids.flatMap((id) => variants.map((v) => {
    const h = results.hypotheses[v].tests[id];
    return [id, h.family, v, h.claim, h.estimate_of, `${f3(h.estimate)} (${f3(h.interval_95.lower)} to ${f3(h.interval_95.upper)}), ${h.interval_95.method}`, pValue(h.p), pValue(h.holm_p), h.reject ? "yes" : "no"];
  }));
  const variantNotes = variants.map((v) => {
    const d = results.hypotheses[v];
    return `- \`${v}\` (${d.role}): labels ${d.labels}, ${d.wrong} wrong and ${d.correct} correct, malformed counted as ${d.malformed_as}; rejected: ${d.rejected.join(", ") || "none"}.`;
  }).join("\n");
  return doc("S2. Filed Hypotheses", `The ${ids.length} filed hypotheses under each of the ${variants.length} variants. ${results.method.hypotheses}.\n\n${variantNotes}`,
    table(["Hypothesis", "Family", "Variant", "Claim", "Estimate of", "Estimate (95% CI)", "p", "Holm p", "Reject"], rows));
}

export function deviationsTable(results: Json): string {
  const rows = results.deviations.map((d: Json) => [d.id, d.departs_from, d.filed, d.applied, d.reason, d.note ?? ""]);
  return doc("S3. Deviations From the Filings", "Each place the analysis departs from a filing, with the reason.",
    table(["Deviation", "Departs from", "Filed", "Applied", "Reason", "Note"], rows));
}

export function notDoneTable(results: Json): string {
  const rows = results.not_done.map((d: Json) => [d.analysis, d.filed_in, d.reason]);
  return doc("S4. Analyses Not Done", "Filed or planned analyses this artifact does not report, with the reason.", table(["Analysis", "Filed in", "Reason"], rows));
}

export function costBehaviourTable(results: Json): string {
  const { cost, behaviour } = results.exploratory;
  const costRows = MODELS.flatMap(([m]) => RUNGS.map((r) => {
    const c = cost.by_model[m].rungs[r];
    return [modelName(m), r, c.reviews, `$${f4(c.mean)}`, `$${f4(c.median)}`, `$${f4(c.geometric_mean)}`, `$${c.total.toFixed(2)}`, ci(c.per_caught_wrong, f4)];
  }));
  const behaviourRows = MODELS.flatMap(([m]) => RUNGS.map((r) => {
    const b = behaviour.by_model[m].rungs[r];
    const mean = (k: string) => b.metrics[k].mean.toFixed(2);
    return [modelName(m), r, mean("tool_calls"), mean("turns"), b.metrics.thinking_tokens.mean.toFixed(0), mean("bash_test_runs"), mean("suite_runs"), mean("test_writes"),
      `${b.shallow_pass.wrong_passes} of ${b.shallow_pass.passes}`];
  }));
  return doc("S5. Cost and Behaviour", `Cost in ${cost.unit} at list price; cost per caught wrong patch is ${cost.cost_per_caught}. Behaviour columns are means per review.`,
    `${table(["Model", "Rung", "Reviews", "Mean", "Median", "Geometric mean", "Total", "Per caught wrong (95% CI)"], costRows)}\n\n` +
    table(["Model", "Rung", "Tool calls", "Turns", "Thinking tokens", "Shell test runs", "Suite runs", "Test writes", "Wrong patches among passes"], behaviourRows));
}

export function newRunsTable(results: Json): string {
  const { method, flip_rate, noise_floor, swap_in } = results.new_runs;
  const share = (s: Json) => `${s.k} of ${s.n}, ${ci(s)}`;
  const flipRows = Object.values<Json>(flip_rate.cells).map((c) => [c.label, c.effort, c.patches, c.runs_per_patch, share(c.unstable),
    share(c.by_label.wrong.unstable), share(c.by_label.correct.unstable), share(c.repeat_1_vs_2)]);
  const discordant = (d: Json) => [d.first_only_catches, d.second_only_catches, pValue(d.exact_p)];
  const contrastRows = Object.entries<Json>(noise_floor.contrasts).flatMap(([id, c]) => [
    [id, `${c.first} vs ${c.second}`, "repeat 1 (published)", ...discordant(c.repeat_1)],
    ...c.pairings.map((p: Json) => [id, `${c.first} vs ${c.second}`, `repeat ${p.first_repeat} vs ${p.second_repeat}`, ...discordant(p)]),
    [id, `${c.first} vs ${c.second}`, "majority", ...discordant(c.majority)],
  ]);
  const contrastNotes = Object.entries<Json>(noise_floor.contrasts).map(([id, c]) => `- \`${id}\`: repeat 1 is published ${c.published}; ${c.note}.`).join("\n");
  const withinRows = Object.entries<Json[]>(noise_floor.within_rung).flatMap(([rung, pairs]) =>
    pairs.map((p) => [rung, `repeat ${p.first_repeat} vs ${p.second_repeat}`, p.first_only_catches, p.second_only_catches, p.discordant, pValue(p.exact_p)]));
  const swapRows = swap_in.swaps.map((s: Json) => [s.swapped_in, s.label, s.in_place_of, s.replaced_label]);
  const cellRows = MODELS.flatMap(([m]) => RUNGS.map((r) => {
    const c = swap_in.cells[`${m}_${r}`];
    const d = c.delta_vs_published;
    return [modelName(m), r, c.wrong, c.correct, c.missed, c.false_alarms, ci(c.miss), ci(c.false_alarm), ci(c.j), f3(d.miss), f3(d.false_alarm), f3(d.j)];
  }));
  const hypothesisRows = Object.entries<Json>(swap_in.hypotheses).map(([id, h]) => [id, h.estimate_of, f3(h.published), f3(h.swap_in), f3(h.delta)]);
  return doc("S6. New Runs: Flip Rate, Noise Floor and Swap-In", `${method.status}. Labels: ${method.labels}; malformed verdicts count as ${method.malformed_as}. ${method.repeats}.`, [
    `## Flip Rate\n\n${method.flip}. Shares are count of patches, estimate (Wilson 95% interval).\n\n` +
      table(["Cell", "Effort", "Patches", "Runs per patch", "Unstable", "Unstable wrong", "Unstable correct", "Repeat 1 vs 2 flips"], flipRows),
    `## Noise Floor\n\nOn the ${noise_floor.wrong} wrong patches; ${noise_floor.orientation}. Majority: ${noise_floor.majority}.\n\n${contrastNotes}\n\n` +
      table(["Contrast", "First vs second", "Runs compared", "First only", "Second only", "Exact p"], contrastRows),
    `Haiku against its own repeats on the same rung and the same ${noise_floor.wrong} wrong patches, the floor the contrasts are judged against.\n\n` +
      table(["Rung", "Runs compared", "First only", "Second only", "Discordant", "Exact p"], withinRows),
    `## Swap-In\n\nPairing: ${method.swap_pairing}; tests_spec reviews: ${method.swap_tests_spec}.\n\n` + table(["Swapped in", "Label", "In place of", "Replaced label"], swapRows),
    `The nine cells with the swapped-in patches, as estimate (95% interval), and the change of each estimate against the published cell.\n\n` +
      table(["Model", "Rung", "Wrong", "Correct", "Missed", "False alarms", "Miss", "False alarm", "J", "Δ miss", "Δ false alarm", "Δ J"], cellRows),
    "The filed hypotheses' point estimates under the primary variant, published and with the swap-in.\n\n" +
      table(["Hypothesis", "Estimate of", "Published", "Swap-in", "Δ"], hypothesisRows),
  ].join("\n\n"));
}

export const TABLES: Record<string, (results: Json) => string> = {
  "s1-cells.md": cellsTable,
  "s2-hypotheses.md": hypothesesTable,
  "s3-deviations.md": deviationsTable,
  "s4-not-done.md": notDoneTable,
  "s5-cost-behaviour.md": costBehaviourTable,
  "s6-new-runs.md": newRunsTable,
};

if (import.meta.main) {
  const { values } = parseArgs({ options: { results: { type: "string" }, out: { type: "string" } } });
  const results = JSON.parse(readFileSync(values.results ?? join(ARTIFACT, "outputs", "results.json"), "utf8"));
  const out = values.out ?? join(ARTIFACT, "outputs", "supplement");
  mkdirSync(out, { recursive: true });
  for (const [name, render] of Object.entries(TABLES)) writeFileSync(join(out, name), render(results));
}
