// Prints the rows of Table 1 and of supplement Tables S27 and S28 for every reviewer setting, in the paper's terms.
import { readFileSync } from "node:fs";
import { INPUTS } from "./inputs.ts";
import { readCsv, readLabels } from "./lib.ts";
import { holm, mcnemarOneSided, tangoNonInferiorityP } from "./stats.ts";
import { ARMS, MODELS } from "./svg.ts";

const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const models = json(INPUTS.models);
const xf = json(INPUTS.crossFamily);
const reviews = readCsv(INPUTS.crossFamilyReviews);
const mainReviews = readCsv(INPUTS.mainReviews);
const EXT_ORDER = [
  "claude-sonnet-5-5-high", "claude-opus-5-5-max", "gpt-5.6-sol-medium", "gpt-5.6-terra-medium", "gpt-5.6-luna-medium",
  "gpt-5.5-medium", "gemini-4-neon-high", "gemini-4-carbon-medium", "kimi-k3-high", "muse-wonder-1.0-high", "composer-2.5-fast",
];
const NAMES: Record<string, string> = { opus: "Claude Opus 5.5", sonnet: "Claude Sonnet 5.5", haiku: "Claude Haiku 5.5" };

const rate = (k: number, n: number) => (k === 0 ? "0" : k === n ? "1.00" : (k / n).toFixed(2).replace(/^0/, ""));
const count = (k: number, n: number) => `${k} (${rate(k, n)})`;
const three = (x: number) => (x < 0 ? "$-$" : "") + Math.abs(x).toFixed(3).replace(/^0/, "");
const NA = "---";
const keyOf = (r: Record<string, string>) => `${r.instance_id}|${r.agent_id}`;

// The paper's labels (Ground Truth v1.1), read as ../../analysis/analyze.ts reads them.
const patchLabels = readLabels(INPUTS.labels, reviews.map((r) => ({ ...r, label: r.label_stratum.replace(/^swe_abs_/, "") })));
const LABELS = new Map([...patchLabels].map(([k, l]) => [k, l.label]));
const accepts = (verdict: string, invalidAccepts: boolean) => verdict === "pass" || (invalidAccepts && verdict !== "fail");

function score(cell: Map<string, string>, invalidAccepts = false) {
  const keys = [...LABELS.keys()];
  if (keys.some((k) => !cell.has(k))) throw new Error("a labelled patch has no review");
  const wrong = keys.filter((k) => LABELS.get(k) === "wrong"), correct = keys.filter((k) => LABELS.get(k) === "correct");
  const fs = wrong.filter((k) => accepts(cell.get(k)!, invalidAccepts)).length, fa = correct.filter((k) => !accepts(cell.get(k)!, invalidAccepts)).length;
  return { fs, fa, wrong: wrong.length, correct: correct.length };
}
const extCell = (m: string) => new Map(reviews.filter((r) => r.model === m).map((r) => [keyOf(r), r.verdict]));
const mainCell = (m: string, a: string) => new Map(mainReviews.filter((r) => r.model === m && r.effort === a).map((r) => [keyOf(r), r.verdict]));

// Checks: the per-review decisions reproduce every released count, and the hypothesis tests reproduce models.json.
for (const m of EXT_ORDER) {
  const s = score(extCell(m)), b = xf.by_model[m];
  if (s.fs !== b.false_success.k || s.fa !== b.false_alarm.k || s.wrong !== b.false_success.n) throw new Error(`${m}: the reviews do not reproduce cross-family.json`);
}
for (const [m] of MODELS) {
  const [lo, me, hi] = ARMS.map((a) => mainCell(m, a));
  ARMS.forEach((a, i) => {
    const s = score([lo, me, hi][i]), r = models.by_model[m].rates[a];
    if (s.fs !== r.miss_rate.k || s.fa !== r.false_alarm_rate.k) throw new Error(`${m} ${a}: the reviews do not reproduce models.json`);
  });
  const keys = [...LABELS.keys()], wrong = keys.filter((k) => LABELS.get(k) === "wrong");
  const pass = (cell: Map<string, string>, k: string) => cell.get(k) === "pass";
  const h1 = mcnemarOneSided(wrong.filter((k) => pass(lo, k) && !pass(hi, k)).length, wrong.filter((k) => !pass(lo, k) && pass(hi, k)).length).exact_p;
  const h2 = tangoNonInferiorityP(wrong.filter((k) => pass(me, k) && !pass(hi, k)).length, wrong.filter((k) => !pass(me, k) && pass(hi, k)).length, wrong.length, 0.15);
  const r4 = (x: number) => Math.round(x * 10000) / 10000, h = models.by_model[m].hypotheses;
  if (r4(h1) !== h.H1.exact_p || r4(h2) !== h.H2.p_noninferiority) throw new Error(`${m}: recomputed H1 or H2 p differs from models.json`);
  const decided = holm({ H1: h1, H2: h2, H3: h.H3.p_one_sided }, 0.025);
  for (const k of ["H1", "H2", "H3"] as const) if (decided[k].reject !== models.by_model[m].holm[k].reject) throw new Error(`${m}: recomputed Holm decision for ${k} differs`);
}

// The coded reasons: Claude Code rows from its findings coding and Cursor rows from the Cursor coding.
const mainFindings = json(INPUTS.mainFindings);
const xfFindings = json(INPUTS.crossFamilyFindings);
const two = (x: number) => (x >= 0.995 ? "1.00" : x.toFixed(2).replace(/^0/, ""));
const withCi = (s: { share: number; ci95: number[] }) => `${two(s.share)} [${s.ci95.map(two).join(", ")}]`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
type Coded = { right_reason: { rejections: number; named: Record<string, { share: number; ci95: number[] }> & { k: number }; partial: number; other: number; no_codable_finding: number }; accepted: { n: number; feedback_named: number; concern: { C2: number } } };
const coded = (where: string, c: Coded | undefined): Coded => {
  if (!c) throw new Error(`no findings coding for ${where}`);
  if (c.right_reason.rejections + c.accepted.n !== 51) throw new Error(`${where}: rejections and acceptances do not cover the 51 wrong patches`);
  return c;
};
const mainCoded = (m: string, a: string) => coded(`${m} ${a}`, mainFindings.by_model[m]?.[a]);
const xfCoded = (m: string) => coded(m, xfFindings.by_setting[m]);
const named = (c: Coded) => count(c.right_reason.named.k, 51);
const GROUPS = ["required", "unclear", "not_required", "no_failing_test"] as const;

const out: string[] = [];

out.push("% Table 1 (tab:results): every setting");
for (const [m] of MODELS) {
  for (const a of ARMS) {
    const r = models.by_model[m].rates[a], c = mainCoded(m, a);
    const v = m === "opus" && a === "medium" ? null : models.versus_opus_medium[`${m}_${a}`];
    const dj = v ? `${three(v.delta_j)} [${v.delta_j_ci_mover.map(three).join(", ")}]` : "reference";
    const invalid = Object.values(models.by_model[m].malformed[a] as Record<string, number>).reduce((s, x) => s + x, 0);
    const notRequired = models.by_model[m].label_question.by_group.not_required[a].miss_rate.k;
    out.push(`${cap(a)} & ${count(r.miss_rate.k, r.miss_rate.n)} & ${count(r.false_alarm_rate.k, r.false_alarm_rate.n)} & ${three(r.balanced_accuracy)} & ${dj} & ${models.by_model[m].cost[a].mean.toFixed(4)} & ${invalid} & ${notRequired} & ${named(c)} & ${c.accepted.concern.C2} \\\\`);
  }
}
for (const m of EXT_ORDER) {
  const b = xf.by_model[m], v = b.versus_paper_opus_medium, c = xfCoded(m);
  const invalid = [...extCell(m).values()].filter((x) => x !== "pass" && x !== "fail").length;
  if (invalid !== b.no_verdict) throw new Error(`${m}: ${invalid} invalid reviews, cross-family.json says ${b.no_verdict}`);
  out.push(`${b.name} & ${count(b.false_success.k, b.false_success.n)} & ${count(b.false_alarm.k, b.false_alarm.n)} & ${three(b.balanced_agreement)} & ${three(v.delta_j)} [${v.delta_j_ci_mover.map(three).join(", ")}] & ${NA} & ${invalid} & ${b.by_requirement.not_required.k} & ${named(c)} & ${c.accepted.concern.C2} \\\\`);
}

out.push("", "<!-- Supplement Table S27: every setting -->");
for (const [m, name] of MODELS) {
  for (const a of ARMS) {
    const g = models.by_model[m].label_question.by_group, r = models.by_model[m].rates[a];
    out.push(`| ${name}, ${a} | ${GROUPS.map((k) => count(g[k][a].miss_rate.k, g[k][a].miss_rate.n)).join(" | ")} | ${count(r.miss_rate.k, r.miss_rate.n)} |`);
  }
}
for (const m of EXT_ORDER) {
  const b = xf.by_model[m], g = b.by_requirement;
  out.push(`| ${b.name} | ${GROUPS.map((k) => count(g[k].k, g[k].n)).join(" | ")} | ${count(b.false_success.k, b.false_success.n)} |`);
}

out.push("", "<!-- Supplement Table S28: every setting -->");
const s28 = (model: string, effort: string, c: Coded) => {
  const rr = c.right_reason;
  return `| ${model} | ${cap(effort)} | ${rr.rejections} | ${withCi(rr.named.of_51)} | ${withCi(rr.named.of_rejections)} | ${rr.partial} | ${rr.other + rr.no_codable_finding} | ${c.accepted.n} | ${c.accepted.feedback_named} | ${c.accepted.concern.C2} |`;
};
for (const [m] of MODELS) for (const a of ARMS) out.push(s28(NAMES[m].replace(/^Claude | 5\.5$/g, ""), a, mainCoded(m, a)));
for (const m of EXT_ORDER) {
  const c = xfCoded(m), name = xfFindings.by_setting[m].name as string;
  out.push(s28(name.slice(0, name.lastIndexOf(", ")), name.slice(name.lastIndexOf(", ") + 2), c));
}
console.log(out.join("\n"));
