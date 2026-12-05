// Prints the numbers the paper's text gives for the cross-family extension, from the same inputs as tables.ts.
import { readFileSync } from "node:fs";
import { INPUTS } from "./inputs.ts";
import { readCsv } from "./lib.ts";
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
say(`Gemini false success ${GEMINI.map(fs).join(" and ")} of ${wrongN}; false alarm ${GEMINI.map(fa).join(" and ")} of ${correctN}`);
say(`Claude at high in the main study: false success ${range(CLAUDE_HIGH.map((r) => r.miss_rate.k))}, false alarm ${range(CLAUDE_HIGH.map((r) => r.false_alarm_rate.k))}`);
say(`GPT false success ${range(GPT.map(fs))}, false alarm ${range(GPT.map(fa))}`);
const MID = ["claude-opus-5-5-max", "kimi-k3-high", "muse-wonder-1.0-high"];
say(`Opus max, Kimi K3, MUSE: false success ${range(MID.map(fs))}, false alarm ${range(MID.map(fa))}; Composer 2.5 false success ${fs("composer-2.5-fast")} (${by["composer-2.5-fast"].false_success.rate})`);
const bas = Object.entries(by).map(([m, b]: [string, any]) => [m, b.balanced_agreement] as [string, number]).sort((a, b) => b[1] - a[1]);
say(`Highest balanced agreement in the extension: ${bas[0][0]} ${bas[0][1]}; lowest: ${bas.at(-1)![0]} ${bas.at(-1)![1]}`);
const claudeBest = ["opus", "sonnet", "haiku"].flatMap((m) => ["low", "medium", "high"].map((a) => [`${m} ${a}`, models.by_model[m].rates[a].balanced_accuracy] as [string, number])).sort((a, b) => b[1] - a[1])[0];
say(`Highest balanced agreement of a Claude Code setting: ${claudeBest[0]} ${claudeBest[1]}; Opus max ${by["claude-opus-5-5-max"].balanced_agreement}`);
const excl = Object.entries(by).filter(([, b]: [string, any]) => b.versus_paper_opus_medium.delta_j_ci_mover[1] < 0 || b.versus_paper_opus_medium.delta_j_ci_mover[0] > 0).map(([m]) => m);
say(`Settings whose ΔJ interval against Opus medium excludes zero: ${excl.join(", ") || "none"}`);
for (const m of [...GEMINI, "composer-2.5-fast"]) {
  const v = by[m].versus_paper_opus_medium;
  say(`${m}: rejects ${v.wrong_reject_both} of the ${v.wrong_reject_both + v.wrong_reject_only_ref} wrong patches Opus medium rejects, and ${v.wrong_reject_only_this} more (exact p ${v.wrong_exact_p_two_sided})`);
}
const nr = (m: string) => by[m].by_requirement.not_required.k;
const fewer = [...GEMINI, ...GPT].map((m) => ref.false_success.k - fs(m)), fewerNr = [...GEMINI, ...GPT].map((m) => refReq.not_required.k - nr(m));
say(`Not-required patches: ${by["gemini-4-neon-high"].by_requirement.not_required.n}; Opus medium accepted ${refReq.not_required.k}, Neon ${nr("gemini-4-neon-high")}, Carbon ${nr("gemini-4-carbon-medium")}`);
say(`Gemini and GPT: ${fewerNr.reduce((s, x) => s + x, 0)} of their ${fewer.reduce((s, x) => s + x, 0)} fewer false successes than Opus medium fall on the not-required patches`);
const toCorrect = labelRows.filter((r) => r.original_label === "wrong" && r.label === "correct").map(key);
const toWrong = labelRows.filter((r) => r.original_label === "correct" && r.label === "wrong").map(key);
const neon = new Map(reviews.filter((r) => r.model === "gemini-4-neon-high").map((r) => [key(r), r.verdict]));
say(`Label changes from SWE-ABS: ${toCorrect.length} wrong to correct, ${toWrong.length} correct to wrong; Neon accepted ${toCorrect.filter((k) => neon.get(k) === "pass").length} of the first and rejected ${toWrong.filter((k) => neon.get(k) !== "pass").length} of the second`);
const ol = Object.entries(by).map(([m, b]: [string, any]) => [m, b.original_labels.balanced_accuracy] as [string, number]).sort((a, b) => a[1] - b[1]);
say(`Original labels: balanced agreement ${ol[0][0]} ${ol[0][1]} to ${ol.at(-1)![0]} ${ol.at(-1)![1]}; Opus medium ${xf.paper_reference["opus-medium"].original_labels?.balanced_accuracy ?? models.original_labels?.by_model?.opus?.rates?.medium?.balanced_accuracy}`);
const p = xf.panel_all;
say(`Panel of eleven: rejected ${p.wrong_rejected_by_any} of ${wrongN} wrong and ${p.correct_rejected_by_any} of ${correctN} correct at least once; majority vote accepts ${p.majority_vote.false_success.k} wrong (${(p.majority_vote.false_success.k / wrongN).toFixed(2)}) and rejects ${p.majority_vote.false_alarm.k} correct (${(p.majority_vote.false_alarm.k / correctN).toFixed(2)})`);
const b = xf.bridge.sonnet_high, o = xf.bridge.opus_max_vs_paper_opus_high;
const sonnetHighCC = models.by_model.sonnet.rates.high;
say(`Bridge, Sonnet high: same decision on ${b.same_verdict} of ${b.patches}; on wrong patches rejected ${b.wrong_reject_only_this} in Cursor only and ${b.wrong_reject_only_ref} in Claude Code only (exact two-sided p ${b.wrong_exact_p_two_sided}, recomputed ${mcnemarOneSided(Math.max(b.wrong_reject_only_this, b.wrong_reject_only_ref), Math.min(b.wrong_reject_only_this, b.wrong_reject_only_ref)).exact_p * 2 > 1 ? 1 : (mcnemarOneSided(Math.max(b.wrong_reject_only_this, b.wrong_reject_only_ref), Math.min(b.wrong_reject_only_this, b.wrong_reject_only_ref)).exact_p * 2).toFixed(3)}); false success ${sonnetHighCC.miss_rate.rate} in Claude Code and ${by["claude-sonnet-5-5-high"].false_success.rate} in Cursor (difference ${b.false_success_diff.estimate}, CI ${b.false_success_diff.ci.join(" to ")}); false alarms ${by["claude-sonnet-5-5-high"].false_alarm.k} in Cursor and ${sonnetHighCC.false_alarm_rate.k} in Claude Code`);
say(`Opus max against Opus high: same decision on ${o.same_verdict} of ${o.patches}; false success ${by["claude-opus-5-5-max"].false_success.rate} against ${models.by_model.opus.rates.high.miss_rate.rate}`);
console.log(lines.join("\n"));
