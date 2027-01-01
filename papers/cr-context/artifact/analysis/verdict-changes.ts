import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv, type Row } from "../../../../harness/analysis/data.ts";
import { GRID, MODELS, MUTED, RUNGS, SERIES, TEXT, line, svgDocument, text, type Model } from "./svg.ts";

const ARTIFACT = join(import.meta.dirname, "..");
const DATA = join(ARTIFACT, "data");
const INPUTS = ["verdict-changes.csv", "haiku-context-catches.csv", "finding-types.csv", "results.csv", "baseline.csv"];
const read = (file: string) => parseCsv(readFileSync(join(DATA, file), "utf8"), file);

const SOURCES = {
  shell: { label: "Shell run", color: SERIES[0] },
  spec: { label: "Task spec", color: SERIES[1] },
  judgment: { label: "Judgment call or other", color: "#a3a29e" },
  no_verdict: { label: "No usable verdict", color: GRID },
} as const;
type Source = keyof typeof SOURCES;

const REASONS: Record<string, { side: "better" | "worse"; source: Source }> = {
  caught_shell_repro: { side: "better", source: "shell" },
  caught_spec_wording: { side: "better", source: "spec" },
  caught_no_verdict: { side: "better", source: "no_verdict" },
  missed_spec_scenario: { side: "worse", source: "spec" },
  missed_not_blocking: { side: "worse", source: "judgment" },
  missed_shell_dropped_reading: { side: "worse", source: "shell" },
  fa_removed_intended_change: { side: "better", source: "spec" },
  fa_removed_other: { side: "better", source: "judgment" },
  fa_added_shell_edge_case: { side: "worse", source: "shell" },
  fa_added_limit_blocking: { side: "worse", source: "judgment" },
  fa_added_no_verdict: { side: "worse", source: "no_verdict" },
};

const decision = (r: Row) => (r.verdict === "pass" ? "accept" : r.verdict === "fail" ? "reject" : "no_verdict");

function checkDecisions(changes: Row[]) {
  const reviews = new Map([...read("results.csv"), ...read("baseline.csv")].map((r) => [`${r.model}|${r.rung}|${r.instance_id}|${r.agent_id}`, decision(r)]));
  for (const c of changes)
    for (const rung of RUNGS) {
      const d = reviews.get(`claude-${c.model}-5-5|${rung}|${c.instance_id}|${c.agent_id}`);
      if (d !== c[rung]) throw new Error(`verdict-changes.csv ${c.model} ${c.instance_id} ${rung}: ${c[rung]} but the review says ${d}`);
    }
}

function summarise() {
  const changes = read("verdict-changes.csv");
  checkDecisions(changes);
  const reasons = Object.fromEntries(
    MODELS.map(([m]) => {
      const rows = changes.filter((c) => c.model === m && c.change_read_only_to_tests_spec);
      const count = (label: string, side: "better" | "worse") => {
        const out: Record<Source, number> = { shell: 0, spec: 0, judgment: 0, no_verdict: 0 };
        for (const r of rows) {
          const reason = REASONS[r.change_read_only_to_tests_spec];
          if (!reason) throw new Error(`unknown reason ${r.change_read_only_to_tests_spec}`);
          if (r.label === label && reason.side === side) out[reason.source]++;
        }
        return out;
      };
      const by = Object.fromEntries(Object.keys(REASONS).map((k) => [k, rows.filter((r) => r.change_read_only_to_tests_spec === k).length]));
      return [m, { by_reason: by, wrong: { better: count("wrong", "better"), worse: count("wrong", "worse") }, correct: { better: count("correct", "better"), worse: count("correct", "worse") } }];
    }),
  );

  const catches = read("haiku-context-catches.csv");
  const tally = (key: string, rows = catches) => rows.reduce<Record<string, number>>((a, r) => ((a[r[key]] = (a[r[key]] ?? 0) + 1), a), {});
  const unique = catches.filter((r) => r.opus_or_sonnet_catch_any_rung === "no");
  const haiku = {
    patches: catches.length,
    caught_on_tests: catches.filter((r) => r.haiku_tests === "reject").length,
    caught_on_tests_spec: catches.filter((r) => r.haiku_tests_spec === "reject").length,
    by_symptom: tally("symptom"),
    by_area: tally("area"),
    no_opus_or_sonnet_catch: unique.length,
    no_opus_or_sonnet_catch_kept_with_spec: unique.filter((r) => r.haiku_tests_spec === "reject").length,
  };

  const types = read("finding-types.csv");
  const typeKeys = Object.keys(types[0]).filter((k) => !["model", "rung", "instance_id", "agent_id", "label"].includes(k));
  const findingTypes = Object.fromEntries(
    MODELS.map(([m]) => [m, Object.fromEntries(RUNGS.map((rung) => [rung, Object.fromEntries(typeKeys.map((k) => [k, types.filter((r) => r.model === m && r.rung === rung && r[k] === "1").length]))]))]),
  );

  const inputs = Object.fromEntries(INPUTS.map((f) => [f, createHash("sha256").update(readFileSync(join(DATA, f))).digest("hex")]));
  return { inputs, note: "Exploratory. Reasons and Haiku's bug areas were coded by one AI coder from the review texts; finding types by keyword patterns. A review without a usable verdict counts as a rejection.", reasons, haiku_context_catches: haiku, finding_types: findingTypes };
}

export function reasonsFigure(out: ReturnType<typeof summarise>): string {
  const W = 440, X0 = 96, X1 = 412, ROW = 20, HEAD = 18, GAP = 6;
  const rows = MODELS.flatMap(([m, name]) => (["wrong", "correct"] as const).map((label) => ({ m, name, label })));
  const max = Math.max(...rows.flatMap(({ m, label }) => (["better", "worse"] as const).map((s) => Object.values(out.reasons[m][label][s]).reduce((a, b) => a + b, 0))));
  const lo = -1 - Math.max(...rows.map(({ m, label }) => Object.values(out.reasons[m][label].worse).reduce((a, b) => a + b, 0)));
  const hi = max;
  const fx = (v: number) => X0 + ((v - lo) / (hi - lo)) * (X1 - X0);
  const Y0 = 76;
  const title = "Why Verdicts Changed From Read-Only to Tests and Task Spec";
  const body: string[] = [text(12, 22, title, { size: 13, color: TEXT, weight: 600 }), text(12, 40, "Patches whose verdict changed, by what drove the change.", { size: 11 })];
  body.push(text(fx(0) - 6, Y0 - 12, "← worse", { size: 11, anchor: "end" }), text(fx(0) + 6, Y0 - 12, "better →", { size: 11 }));
  let y = Y0;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / 2) * 2; t <= hi; t += 2) ticks.push(t);
  const yEnd = Y0 + rows.length * ROW + MODELS.length * HEAD + (MODELS.length - 1) * GAP;
  for (const t of ticks) body.push(line(fx(t), Y0 - 4, fx(t), yEnd, GRID), text(fx(t), yEnd + 14, String(Math.abs(t)), { size: 10, anchor: "middle" }));
  body.push(text((X0 + X1) / 2, yEnd + 30, "Patches", { size: 11, anchor: "middle" }));
  rows.forEach(({ m, name, label }, i) => {
    if (label === "wrong") {
      if (i > 0) y += GAP;
      body.push(text(12, y + 13, name, { size: 11, color: TEXT, weight: 600 }));
      y += HEAD;
    }
    body.push(text(X0 - 8, y + 13, label === "wrong" ? "Wrong" : "Correct", { size: 11, anchor: "end" }));
    for (const side of ["better", "worse"] as const) {
      let at = 0;
      for (const src of Object.keys(SOURCES) as Source[]) {
        const n = out.reasons[m as Model][label][side][src];
        if (!n) continue;
        const a = side === "better" ? at : -at - n;
        body.push(`<rect x="${(fx(a) + 1).toFixed(1)}" y="${(y + 2).toFixed(1)}" width="${(fx(a + n) - fx(a) - 2).toFixed(1)}" height="${ROW - 5}" rx="2" fill="${SOURCES[src].color}"/>`);
        at += n;
      }
      const total = at;
      if (total) body.push(text(side === "better" ? fx(total) + 4 : fx(-total) - 4, y + 13, String(total), { size: 10, anchor: side === "better" ? "start" : "end" }));
    }
    y += ROW;
  });
  body.push(line(fx(0), Y0 - 4, fx(0), yEnd, MUTED, 1.2));
  const ly = yEnd + 52;
  (Object.keys(SOURCES) as Source[]).forEach((src, i) => {
    const lx = 12 + (i % 2) * 160, yy = ly + Math.floor(i / 2) * 16;
    body.push(`<rect x="${lx}" y="${yy - 9}" width="10" height="10" rx="2" fill="${SOURCES[src].color}"/>`, text(lx + 14, yy, SOURCES[src].label, { size: 10, color: TEXT }));
  });
  const desc = rows.map(({ m, name, label }) => `${name} ${label}: better ${JSON.stringify(out.reasons[m as Model][label].better)}, worse ${JSON.stringify(out.reasons[m as Model][label].worse)}`).join("; ");
  return svgDocument(W, ly + 30, title, `Diverging stacked bars per model and label. ${desc}.`, body);
}

if (import.meta.main) {
  const out = summarise();
  writeFileSync(join(ARTIFACT, "outputs", "verdict-changes.json"), JSON.stringify(out, null, 2) + "\n");
  writeFileSync(join(ARTIFACT, "figures", "fig5-change-reasons.svg"), reasonsFigure(out));
}
