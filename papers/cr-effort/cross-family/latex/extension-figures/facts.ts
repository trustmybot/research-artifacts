// Prints the numbers the paper's text gives for the cross-family extension, from the same inputs as tables.ts.
import { readFileSync } from "node:fs";
import { INPUTS } from "./inputs.ts";
import { median, readCsv } from "./lib.ts";
import { mcnemarOneSided } from "./stats.ts";

const xf = JSON.parse(readFileSync(INPUTS.crossFamily, "utf8"));
const models = JSON.parse(readFileSync(INPUTS.models, "utf8"));
const reviews = readCsv(INPUTS.crossFamilyReviews);
const labelRows = readCsv(INPUTS.labels).filter((r) => r.set === "main");
const key = (r: Record<string, string>) => `${r.instance_id}|${r.agent_id}`;
const label = new Map(labelRows.map((r) => [key(r), r.label]));
const original = new Map(labelRows.map((r) => [key(r), r.original_label]));
const by = xf.by_model, ref = xf.paper_reference["opus-medium"], refReq = xf.paper_reference_by_requirement["opus-medium"];
const range = (xs: number[]) => (Math.min(...xs) === Math.max(...xs) ? `${xs[0]}` : `${Math.min(...xs)} to ${Math.max(...xs)}`);
const fs = (m: string) => by[m].false_success.k, fa = (m: string) => by[m].false_alarm.k;
const GEMINI = ["gemini-4-neon-high", "gemini-4-carbon-medium"], GPT = ["gpt-5.6-sol-medium", "gpt-5.6-terra-medium", "gpt-5.6-luna-medium", "gpt-5.5-medium"];
const CLAUDE_HIGH = ["opus", "sonnet", "haiku"].map((m) => models.by_model[m].rates.high);

const lines: string[] = [];
const say = (s: string) => lines.push(s);
const wrongN = by["gemini-4-neon-high"].false_success.n, correctN = by["gemini-4-neon-high"].false_alarm.n;
say(`Labels: ${wrongN} wrong, ${correctN} correct`);
say(`Gemini miss ${GEMINI.map(fs).join(" and ")} of ${wrongN}; false alarm ${GEMINI.map(fa).join(" and ")} of ${correctN}`);
say(`Claude at high in the main study: miss ${range(CLAUDE_HIGH.map((r) => r.miss_rate.k))}, false alarm ${range(CLAUDE_HIGH.map((r) => r.false_alarm_rate.k))}`);
say(`GPT miss ${range(GPT.map(fs))}, false alarm ${range(GPT.map(fa))}`);
const MID = ["claude-opus-5-5-max", "kimi-k3-high", "muse-wonder-1.0-high"];
say(`Opus max, Kimi K3, MUSE: miss ${range(MID.map(fs))}, false alarm ${range(MID.map(fa))}; Composer 2.5 miss ${fs("composer-2.5-fast")} (${by["composer-2.5-fast"].false_success.rate})`);
const bas = Object.entries(by).map(([m, b]: [string, any]) => [m, b.balanced_agreement] as [string, number]).sort((a, b) => b[1] - a[1]);
say(`Highest balanced accuracy in the extension: ${bas[0][0]} ${bas[0][1]}; lowest: ${bas.at(-1)![0]} ${bas.at(-1)![1]}`);
const claudeBest = ["opus", "sonnet", "haiku"].flatMap((m) => ["low", "medium", "high"].map((a) => [`${m} ${a}`, models.by_model[m].rates[a].balanced_accuracy] as [string, number])).sort((a, b) => b[1] - a[1])[0];
say(`Highest balanced accuracy of a Claude Code setting: ${claudeBest[0]} ${claudeBest[1]}; Opus max ${by["claude-opus-5-5-max"].balanced_agreement}`);
const excl = Object.entries(by).filter(([, b]: [string, any]) => b.versus_paper_opus_medium.delta_j_ci_mover[1] < 0 || b.versus_paper_opus_medium.delta_j_ci_mover[0] > 0).map(([m]) => m);
say(`Settings whose ΔJ interval against Opus medium excludes zero: ${excl.join(", ") || "none"}`);
for (const m of [...GEMINI, "composer-2.5-fast"]) {
  const v = by[m].versus_paper_opus_medium;
  say(`${m}: rejects ${v.wrong_reject_both} of the ${v.wrong_reject_both + v.wrong_reject_only_ref} wrong patches Opus medium rejects, and ${v.wrong_reject_only_this} more (exact p ${v.wrong_exact_p_two_sided})`);
}
const nr = (m: string) => by[m].by_requirement.not_required.k;
const fewer = [...GEMINI, ...GPT].map((m) => ref.false_success.k - fs(m)), fewerNr = [...GEMINI, ...GPT].map((m) => refReq.not_required.k - nr(m));
say(`Not-required patches: ${by["gemini-4-neon-high"].by_requirement.not_required.n}; Opus medium accepted ${refReq.not_required.k}, Neon ${nr("gemini-4-neon-high")}, Carbon ${nr("gemini-4-carbon-medium")}`);
say(`Gemini and GPT: ${fewerNr.reduce((s, x) => s + x, 0)} of their ${fewer.reduce((s, x) => s + x, 0)} fewer misses than Opus medium fall on the not-required patches`);
const toCorrect = labelRows.filter((r) => r.original_label === "wrong" && r.label === "correct").map(key);
const toWrong = labelRows.filter((r) => r.original_label === "correct" && r.label === "wrong").map(key);
const neon = new Map(reviews.filter((r) => r.model === "gemini-4-neon-high").map((r) => [key(r), r.verdict]));
say(`Label changes from SWE-ABS: ${toCorrect.length} wrong to correct, ${toWrong.length} correct to wrong; Neon accepted ${toCorrect.filter((k) => neon.get(k) === "pass").length} of the first and rejected ${toWrong.filter((k) => neon.get(k) !== "pass").length} of the second`);
const ol = Object.entries(by).map(([m, b]: [string, any]) => [m, b.original_labels.balanced_accuracy] as [string, number]).sort((a, b) => a[1] - b[1]);
say(`Original labels: balanced accuracy ${ol[0][0]} ${ol[0][1]} to ${ol.at(-1)![0]} ${ol.at(-1)![1]}; Opus medium ${xf.paper_reference["opus-medium"].original_labels?.balanced_accuracy ?? models.original_labels?.by_model?.opus?.rates?.medium?.balanced_accuracy}`);
const p = xf.panel_all;
say(`Panel of eleven: rejected ${p.wrong_rejected_by_any} of ${wrongN} wrong and ${p.correct_rejected_by_any} of ${correctN} correct at least once; majority vote accepts ${p.majority_vote.false_success.k} wrong (${(p.majority_vote.false_success.k / wrongN).toFixed(2)}) and rejects ${p.majority_vote.false_alarm.k} correct (${(p.majority_vote.false_alarm.k / correctN).toFixed(2)})`);
const b = xf.bridge.sonnet_high, o = xf.bridge.opus_max_vs_paper_opus_high;
const sonnetHighCC = models.by_model.sonnet.rates.high;
say(`Bridge, Sonnet high: same decision on ${b.same_verdict} of ${b.patches}; on wrong patches rejected ${b.wrong_reject_only_this} in Cursor only and ${b.wrong_reject_only_ref} in Claude Code only (exact two-sided p ${b.wrong_exact_p_two_sided}, recomputed ${mcnemarOneSided(Math.max(b.wrong_reject_only_this, b.wrong_reject_only_ref), Math.min(b.wrong_reject_only_this, b.wrong_reject_only_ref)).exact_p * 2 > 1 ? 1 : (mcnemarOneSided(Math.max(b.wrong_reject_only_this, b.wrong_reject_only_ref), Math.min(b.wrong_reject_only_this, b.wrong_reject_only_ref)).exact_p * 2).toFixed(3)}); miss ${sonnetHighCC.miss_rate.rate} in Claude Code and ${by["claude-sonnet-5-5-high"].false_success.rate} in Cursor (difference ${b.false_success_diff.estimate}, CI ${b.false_success_diff.ci.join(" to ")}); false alarms ${by["claude-sonnet-5-5-high"].false_alarm.k} in Cursor and ${sonnetHighCC.false_alarm_rate.k} in Claude Code`);
say(`Opus max against Opus high: same decision on ${o.same_verdict} of ${o.patches}; miss ${by["claude-opus-5-5-max"].false_success.rate} against ${models.by_model.opus.rates.high.miss_rate.rate}`);
// RQ6 coding of the extension's reviews of the wrong patches.
const rq6 = JSON.parse(readFileSync(INPUTS.crossFamilyFindings, "utf8"));
const mainRq6 = JSON.parse(readFileSync(INPUTS.mainFindings, "utf8"));
const FAMILIES: [string, string[]][] = [
  ["Gemini", ["gemini-4-neon-high", "gemini-4-carbon-medium"]],
  ["GPT", ["gpt-5.6-sol-medium", "gpt-5.6-terra-medium", "gpt-5.6-luna-medium", "gpt-5.5-medium"]],
  ["Claude in Cursor", ["claude-sonnet-5-5-high", "claude-opus-5-5-max"]],
  ["Kimi, MUSE and Composer", ["kimi-k3-high", "muse-wonder-1.0-high", "composer-2.5-fast"]],
];
const pool = (settings: string[]) => settings.reduce((t, s) => {
  const c = rq6.by_setting[s], v = rq6.versus_opus_medium[s];
  return {
    rejections: t.rejections + c.right_reason.rejections, named: t.named + c.right_reason.named.k, partial: t.partial + c.right_reason.partial,
    other: t.other + c.right_reason.other + c.right_reason.no_codable_finding, accepted: t.accepted + c.accepted.n, feedbackNamed: t.feedbackNamed + c.accepted.feedback_named,
    c2: t.c2 + c.accepted.concern.C2, extra: t.extra + v.rejected_where_opus_medium_accepted, extraNamed: t.extraNamed + v.named, extraPartial: t.extraPartial + v.partial, extraOther: t.extraOther + v.other,
  };
}, { rejections: 0, named: 0, partial: 0, other: 0, accepted: 0, feedbackNamed: 0, c2: 0, extra: 0, extraNamed: 0, extraPartial: 0, extraOther: 0 });
const two = (x: number) => x.toFixed(2);
const all = pool(rq6.settings);
say(`RQ6, extension: ${all.named} of ${all.rejections} rejections named the tested defect (${two(all.named / all.rejections)}), ${all.partial} in part, ${all.other} something else; ${all.feedbackNamed} of ${all.accepted} acceptances named it in feedback and ${all.c2} named a specific concern but passed`);
let mainRejections = 0, mainNamed = 0, mainMaxOf51 = 0;
for (const effs of Object.values(mainRq6.by_model) as Record<string, any>[]) for (const c of Object.values(effs)) { mainRejections += c.right_reason.rejections; mainNamed += c.right_reason.named.k; mainMaxOf51 = Math.max(mainMaxOf51, c.right_reason.named.of_51.share); }
say(`RQ6, main study: ${mainNamed} of ${mainRejections} rejections named it (${two(mainNamed / mainRejections)}); highest named share of the 51 patches ${two(mainMaxOf51)}`);
for (const [family, settings] of FAMILIES) {
  const p = pool(settings);
  say(`RQ6, ${family}: named ${p.named} of ${p.rejections} rejections (${two(p.named / p.rejections)}), partial ${p.partial}, other ${p.other}; of the ${p.extra} wrong patches they rejected that Opus medium accepted, ${p.extraNamed} named, ${p.extraPartial} partial, ${p.extraOther} other; acceptances ${p.accepted}, feedback named ${p.feedbackNamed}, specific concern ${p.c2}`);
}
const shares = rq6.settings.map((s: string) => [s, rq6.by_setting[s].right_reason.named.of_rejections.share, rq6.by_setting[s].right_reason.named.of_51.share] as [string, number, number]);
const lo = shares.reduce((a: [string, number, number], b: [string, number, number]) => (b[1] < a[1] ? b : a)), hi = shares.reduce((a: [string, number, number], b: [string, number, number]) => (b[1] > a[1] ? b : a));
const lo51 = shares.reduce((a: [string, number, number], b: [string, number, number]) => (b[2] < a[2] ? b : a)), hi51 = shares.reduce((a: [string, number, number], b: [string, number, number]) => (b[2] > a[2] ? b : a));
say(`RQ6, named share of rejections ${lo[0]} ${two(lo[1])} to ${hi[0]} ${two(hi[1])}; of the 51 patches ${lo51[0]} ${two(lo51[2])} to ${hi51[0]} ${two(hi51[2])}`);
const ag = rq6.agreement;
const kappa = (k: string) => `${(ag[k].percent.value * 100).toFixed(1)}%, kappa ${two(ag[k].kappa.value)} [${two(ag[k].kappa.lower)}, ${two(ag[k].kappa.upper)}], AC1 ${two(ag[k].ac1.value)}`;
say(`RQ6 agreement before adjudication: review level ${kappa("M.review_level")}; concern ${kappa("A.concern")}; feedback score ${kappa("A.feedback_score")}`);
const adj = rq6.adjudication;
say(`RQ6 adjudication: ${adj.M.n + adj.A.n} codes (${adj.M.n} pair scores, ${adj.A.n} acceptance codes): ${adj.M.a + adj.A.a} took coder A's code, ${adj.M.b + adj.A.b} coder B's, ${adj.M.third + adj.A.third} a third code; ${rq6.one_coder.M + rq6.one_coder.A} one-coder codes; ${rq6.lower_unadjudicated.M + rq6.lower_unadjudicated.A} unadjudicated lower scores`);

// Work per review (Figures 3 and 4): medians of thinking, turns, tool calls and wall time by setting.
const mainReviews = readCsv(INPUTS.mainReviews);
type Work = { turns: number; calls: number; wall: number };
const workOf = (rows: Record<string, string>[], turns: string, wall: (r: Record<string, string>) => number): Work =>
  ({ turns: median(rows.map((r) => Number(r[turns]))), calls: median(rows.map((r) => Number(r.tool_calls))), wall: Number(median(rows.map(wall)).toFixed(2)) });
const ccWork = ["opus", "sonnet", "haiku"].flatMap((m) => ["low", "medium", "high"].map((a) => [`${m} ${a}`, workOf(mainReviews.filter((r) => r.model === m && r.effort === a), "turns", (r) => Number(r.wall_ms) / 60000)] as [string, Work]));
const cuWork = Object.keys(by).map((m) => [m, workOf(reviews.filter((r) => r.model === m), "assistant_turns", (r) => Number(r.wall_s) / 60)] as [string, Work]);
const top = (k: keyof Work) => Math.max(...ccWork.map(([, w]) => w[k]));
const spanOf = (ws: [string, Work][], k: keyof Work) => range(ws.map(([, w]) => w[k]));
say(`Median thinking tokens by effort: ${["opus", "sonnet", "haiku"].map((m) => `${m} ${["low", "medium", "high"].map((a) => median(mainReviews.filter((r) => r.model === m && r.effort === a).map((r) => Number(r.thinking_tokens)))).join(", ")}`).join("; ")}`);
say(`Median per review, Claude Code: turns ${spanOf(ccWork, "turns")}, tool calls ${spanOf(ccWork, "calls")}, wall time ${spanOf(ccWork, "wall")} minutes`);
const beyond = cuWork.filter(([, w]) => w.turns > top("turns") && w.calls > top("calls") && w.wall > top("wall"));
say(`Median per review, Cursor: turns ${spanOf(cuWork, "turns")}, tool calls ${spanOf(cuWork, "calls")}, wall time ${spanOf(cuWork, "wall")} minutes; above every Claude Code setting on all three: ${beyond.length} of ${cuWork.length}, all but ${cuWork.filter(([m]) => !beyond.some(([b]) => b === m)).map(([m]) => m).join(", ")} (turns ${spanOf(beyond, "turns")}, tool calls ${spanOf(beyond, "calls")})`);
console.log(lines.join("\n"));
