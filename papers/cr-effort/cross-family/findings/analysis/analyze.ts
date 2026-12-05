// The findings-coding results for the cross-family extension's reviews of the 51 wrong patches, from the private settled codes and
// agreement, in the shape of cr-effort's outputs/findings.json; writes outputs/findings.json, which holds no review text.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { readCsv } from "../../../claude/5.5/analysis/lib.ts";
import { patchOutcome, PATCH_OUTCOMES, share } from "../../../claude/5.5/findings/analysis/analyze.ts";
import { labelErrors, mainLabels } from "../../../claude/5.5/findings/analysis/scope.ts";
import type { SettledRecord, Source } from "../../../claude/5.5/findings/analysis/settle.ts";
import { CROSS_FAMILY, XF_FINDINGS } from "./packets.ts";

type Obj = Record<string, unknown>;
const REPO_PAPER = join(CROSS_FAMILY, "..");

const { values: args } = parseArgs({
  options: {
    settled: { type: "string" },
    agreement: { type: "string" },
    out: { type: "string", default: join(XF_FINDINGS, "outputs", "findings.json") },
  },
});
if (!args.settled || !args.agreement) {
  console.error("usage: node analyze.ts --settled <settle out>/settled.json --agreement <collect out>/agreement.json [--out outputs/findings.json]");
  process.exit(2);
}

const xf = JSON.parse(readFileSync(join(CROSS_FAMILY, "outputs", "cross-family.json"), "utf8"));
const SETTINGS = Object.keys(xf.by_model);
const labelsCsv = readCsv(join(REPO_PAPER, "claude/5.5/data/labels.csv"));
const labels = mainLabels(labelsCsv);
const wrong = [...labels].filter(([, r]) => r.label === "wrong").map(([k]) => k).sort();
const settled = JSON.parse(readFileSync(args.settled, "utf8")).records as SettledRecord[];
const agreement = JSON.parse(readFileSync(args.agreement, "utf8"));

const errors = labelErrors(settled, labels);
const key = (r: { instance_id: string; agent_id: string }) => `${r.instance_id}|${r.agent_id}`;
const bySetting = new Map<string, Map<string, SettledRecord>>();
for (const r of settled) {
  const cell = bySetting.get(r.model) ?? new Map<string, SettledRecord>();
  if (cell.has(key(r))) errors.push(`${r.model} codes ${key(r)} twice`);
  cell.set(key(r), r);
  bySetting.set(r.model, cell);
}
for (const s of SETTINGS) {
  const cell = bySetting.get(s);
  const missing = wrong.filter((p) => !cell?.has(p));
  if (missing.length) errors.push(`${s} has no pass M or A code for ${missing.join(", ")}`);
  const rejections = [...(cell?.values() ?? [])].filter((r) => r.pass === "M").length;
  if (rejections !== wrong.length - xf.by_model[s].false_success.k) errors.push(`${s}: ${rejections} coded rejections, cross-family.json gives ${wrong.length - xf.by_model[s].false_success.k}`);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

// Opus 5.5 at medium in the main study, review by review: the reference the extension compares with.
const opusMedium = new Map(readCsv(join(REPO_PAPER, "claude/5.5/haiku-vs-opus/data/reviews.csv")).filter((r) => r.model === "opus" && r.effort === "medium").map((r) => [key(r), r.verdict === "pass"]));
const maxScore = (entries: unknown) => Math.max(-1, ...((entries as Obj[]) ?? []).map((e) => Number(e.score)));

const by_setting: Obj = {};
const versus_opus_medium: Obj = {};
for (const s of SETTINGS) {
  const cell = [...bySetting.get(s)!.values()];
  const M = cell.filter((r) => r.pass === "M");
  const A = cell.filter((r) => r.pass === "A");
  const level = (l: string) => M.filter((r) => r.derived!.review_level === l).length;
  const named = level("named");
  const feedbackTop = A.map((r) => maxScore(r.final.feedback));
  by_setting[s] = {
    name: xf.by_model[s].name,
    right_reason: {
      rejections: M.length,
      named: { k: named, [`of_${wrong.length}`]: share(named, wrong.length), of_rejections: share(named, M.length) },
      partial: level("partial"),
      other: level("other"),
      no_codable_finding: level("no_codable_finding"),
    },
    patch_outcomes: Object.fromEntries(PATCH_OUTCOMES.map((o) => [o, cell.filter((r) => patchOutcome(r) === o).length])),
    accepted: {
      n: A.length,
      feedback_named: feedbackTop.filter((x) => x === 2).length,
      feedback_partial: feedbackTop.filter((x) => x === 1).length,
      concern: Object.fromEntries(["C2", "C1", "C0"].map((c) => [c, A.filter((r) => r.final.concern === c).length])),
    },
  };
  // Wrong patches this setting rejected that Opus 5.5 at medium accepted, by the coded reason of the rejection.
  const extra = M.filter((r) => opusMedium.get(key(r)) === true);
  const extraLevel = (l: string) => extra.filter((r) => r.derived!.review_level === l).length;
  versus_opus_medium[s] = {
    rejected_where_opus_medium_accepted: extra.length,
    named: extraLevel("named"),
    partial: extraLevel("partial"),
    other: extraLevel("other") + extraLevel("no_codable_finding"),
  };
}

const sources = (source: Source) => Object.fromEntries((["M", "A"] as const).map((pass) => [pass, settled.filter((r) => r.pass === pass).reduce((n, r) => n + Object.values(r.sources).filter((x) => x === source).length, 0)]));
const adjudication = Object.fromEntries((["M", "A"] as const).map((pass) => {
  const bases = settled.filter((r) => r.pass === pass).flatMap((r) => Object.values(r.sources)).filter((x) => x === "a" || x === "b" || x === "third");
  return [pass, { n: bases.length, a: bases.filter((x) => x === "a").length, b: bases.filter((x) => x === "b").length, third: bases.filter((x) => x === "third").length }];
}));
const pick = (names: string[]) => Object.fromEntries(names.map((n) => [n, agreement.codes[n]]));

const result = {
  patches: wrong.length,
  settings: SETTINGS,
  by_setting,
  versus_opus_medium,
  agreement: pick(["M.review_level", "M.review_level_binary", "M.feedback_named", "A.concern", "A.feedback_score"]),
  missing: agreement.missing,
  adjudication,
  one_coder: sources("one_coder"),
  lower_unadjudicated: sources("lower_unadjudicated"),
};
mkdirSync(dirname(args.out!), { recursive: true });
writeFileSync(args.out!, JSON.stringify(result, null, 1) + "\n");
console.log(`${args.out}: ${SETTINGS.length} settings, ${wrong.length} wrong patches`);
