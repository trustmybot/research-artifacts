import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { GRID, MODELS, MUTED, RUNGS, RUNG_LABELS, SERIES, TEXT, line, marker, modelLabel, pct, svgDocument, text, type Model, type Rung } from "./svg.ts";

const ARTIFACT = join(import.meta.dirname, "..");

type Json = Record<string, any>;
type Interval = { estimate: number; lower: number; upper: number };

const cellOf = (results: Json, model: Model, rung: Rung) => {
  const cell = results.cells[`${model}_${rung}`];
  if (!cell) throw new Error(`results.json has no cell ${model}_${rung}`);
  return cell;
};
const fmt = (x: number) => x.toFixed(3);
const ci = (i: Interval) => `${fmt(i.estimate)} (${fmt(i.lower)} to ${fmt(i.upper)})`;

const legend = (y: number, note: string) => [
  ...MODELS.flatMap(([m], mi) => [marker(mi, 30 + mi * 175, y - 4, SERIES[mi]), text(42 + mi * 175, y, modelLabel(m), { size: 12, color: TEXT })]),
  text(696, y, note, { size: 11, anchor: "end" }),
];

const narrowLegend = (y: number) =>
  MODELS.flatMap(([m], mi) => [marker(mi, 18 + mi * 142, y - 4, SERIES[mi]), text(28 + mi * 142, y, modelLabel(m), { size: 10, color: TEXT })]);

type LadderMetric = "catch" | "false_alarm" | "j";
function ladderPanel(results: Json, x0: number, y0: number, w: number, h: number, metric: LadderMetric, heading: string, domain: [number, number], step: number): string[] {
  const left = x0 + 40;
  const [lo, hi] = domain;
  const y = (v: number) => y0 + h - ((v - lo) / (hi - lo)) * h;
  const out = [text(x0, y0 - 14, heading, { size: 13, color: TEXT, weight: 600 })];
  const ticks = Math.round((hi - lo) / step);
  for (let i = 0; i <= ticks; i++) {
    const t = lo + i * step;
    const label = metric === "j" ? t.toFixed(1) : pct(t);
    out.push(line(left, y(t), x0 + w, y(t), Math.abs(t) < 1e-9 && metric === "j" ? MUTED : GRID), text(left - 6, y(t) + 4, label, { anchor: "end", size: 11 }));
  }
  const group = (x0 + w - left) / RUNGS.length;
  RUNGS.forEach((rung, ri) => {
    const center = left + group * (ri + 0.5);
    out.push(text(center, y0 + h + 18, RUNG_LABELS[rung], { anchor: "middle", size: 11, color: TEXT }));
    MODELS.forEach(([m], mi) => {
      const v: Interval = cellOf(results, m, rung)[metric];
      const cx = center + (mi - 1) * 16;
      out.push(line(cx, y(v.lower), cx, y(v.upper), SERIES[mi], 2, 0.6), marker(mi, cx, y(v.estimate), SERIES[mi]));
    });
  });
  return out;
}

function niceDomain(values: number[], step: number, floor: number, ceiling: number): [number, number] {
  return [Math.max(floor, Math.floor(Math.min(...values) / step) * step), Math.min(ceiling, Math.ceil(Math.max(...values) / step) * step)];
}

export function ladderFigure(results: Json): string {
  const jValues = MODELS.flatMap(([m]) => RUNGS.flatMap((r) => [cellOf(results, m, r).j.lower, cellOf(results, m, r).j.upper]));
  const desc = MODELS.map(([m, name]) => `${name}: ${RUNGS.map((r) => {
    const c = cellOf(results, m, r);
    return `${r} catch ${ci(c.catch)}, false alarm ${ci(c.false_alarm)}, J ${ci(c.j)}`;
  }).join("; ")}`).join(". ");
  const title = "Catch Rate, False Alarm and Youden's J by Rung and Model";
  const n = cellOf(results, MODELS[0][0], RUNGS[0]);
  return svgDocument(720, 350, title, `Dot plot with 95% intervals (Wilson for rates, Newcombe method 10 for J). ${desc}.`, [
    text(24, 30, title, { size: 14, color: TEXT, weight: 600 }),
    text(24, 48, `${n.wrong} wrong and ${n.correct} correct patches per cell, corrected labels; a review without a usable verdict counts as a rejection.`, { size: 12 }),
    ...ladderPanel(results, 24, 96, 216, 170, "catch", "Catch Rate", [0, 1], 0.2),
    ...ladderPanel(results, 256, 96, 216, 170, "false_alarm", "False Alarm", [0, 1], 0.2),
    ...ladderPanel(results, 488, 96, 216, 170, "j", "Youden's J", niceDomain(jValues, 0.2, -1, 1), 0.2),
    ...legend(330, "Whiskers: 95% CI"),
  ]);
}

export function costAgreementFigure(results: Json): string {
  const W = 440, H = 340, X0 = 56, X1 = 428, Y0 = 60, Y1 = 270;
  const points = MODELS.flatMap(([m], mi) => RUNGS.map((rung) => {
    const c = cellOf(results, m, rung);
    return { m, mi, rung, x: c.cost_per_review.mean as number, y: c.balanced_agreement as Interval };
  }));
  const TICKS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1];
  const xs = points.map((p) => p.x);
  const lo = Math.log10(Math.min(...xs)) - 0.3, hi = Math.log10(Math.max(...xs)) + 0.42;
  const fx = (v: number) => X0 + ((Math.log10(v) - lo) / (hi - lo)) * (X1 - X0);
  const [yMin, yMax] = niceDomain(points.flatMap((p) => [p.y.lower, p.y.upper]), 0.05, 0, 1);
  const fy = (v: number) => Y1 - ((v - yMin) / (yMax - yMin)) * (Y1 - Y0);
  const title = "Mean Cost Versus Balanced Accuracy by Model and Rung";
  const body: string[] = [
    text(12, 22, title, { size: 13, color: TEXT, weight: 600 }),
    text(12, 40, "Higher and further left is better. Log cost scale; whiskers are 95% CIs.", { size: 11 }),
  ];
  for (const t of TICKS.filter((t) => Math.log10(t) >= lo && Math.log10(t) <= hi)) body.push(line(fx(t), Y0, fx(t), Y1), text(fx(t), Y1 + 18, `$${t}`, { anchor: "middle", size: 11 }));
  for (let t = yMin; t <= yMax + 1e-9; t += 0.05) body.push(line(X0, fy(t), X1, fy(t)), text(X0 - 6, fy(t) + 4, t.toFixed(2), { anchor: "end", size: 11 }));
  body.push(`<text x="0" y="0" transform="translate(16 ${fy((yMin + yMax) / 2).toFixed(1)}) rotate(-90)" font-size="11" fill="${MUTED}" text-anchor="middle">Balanced Accuracy</text>`);
  body.push(text((X0 + X1) / 2, Y1 + 36, "Mean Cost per Review (USD, List Price)", { anchor: "middle", size: 11 }));
  const desc: string[] = [];
  MODELS.forEach(([m, name], mi) => {
    const pts = points.filter((p) => p.m === m);
    body.push(`<polyline points="${pts.map((p) => `${fx(p.x).toFixed(1)},${fy(p.y.estimate).toFixed(1)}`).join(" ")}" fill="none" stroke="${SERIES[mi]}" stroke-width="2" stroke-linejoin="round" stroke-opacity="0.7"/>`);
    for (const p of pts) body.push(line(fx(p.x), fy(p.y.lower), fx(p.x), fy(p.y.upper), SERIES[mi], 2, 0.45));
    [...pts].sort((a, b) => a.x - b.x).forEach((p, order) => {
      const [dx, y, anchor] = [[3, fy(Math.max(...pts.map((q) => q.y.upper))) - 5, "end"], [0, fy(Math.min(...pts.map((q) => q.y.lower))) + 13, "middle"], [9, fy(p.y.estimate) + 4, "start"]][order] as [number, number, string];
      body.push(marker(mi, fx(p.x), fy(p.y.estimate), SERIES[mi]), text(fx(p.x) + dx, y, RUNG_LABELS[p.rung], { size: 10, color: TEXT, anchor }));
      desc.push(`${name} ${p.rung}: ${ci(p.y)} at $${p.x.toFixed(4)}`);
    });
  });
  body.push(...narrowLegend(H - 12));
  return svgDocument(W, H, title, `Scatter of mean cost per review against balanced accuracy, rungs joined per model. ${desc.join("; ")}.`, body);
}

export function transitionsFigure(results: Json): string {
  const transitions = results.exploratory.transitions;
  const patterns = Object.keys(transitions.by_model[MODELS[0][0]].patterns.wrong);
  const counts = (m: Model) => transitions.by_model[m].patterns.wrong as Record<string, number>;
  const max = Math.max(...MODELS.flatMap(([m]) => patterns.map((p) => counts(m)[p] ?? 0)));
  const top = Math.ceil(max / 5) * 5;
  const W = 440, X0 = 150, X1 = 420, Y0 = 72, BAR = 8, ROW = 3 * BAR + 7;
  const Y1 = Y0 + patterns.length * ROW;
  const H = Y1 + 62;
  const fx = (v: number) => X0 + (v / top) * (X1 - X0);
  const title = "Verdict Patterns on Wrong Patches Across the Three Rungs";
  const wrong = cellOf(results, MODELS[0][0], RUNGS[0]).wrong;
  const body: string[] = [
    text(12, 22, title, { size: 13, color: TEXT, weight: 600 }),
    text(12, 40, `Each of the ${wrong} wrong patches by its verdict on the three rungs, in the`, { size: 11 }),
    text(12, 54, "order read-only / tests / tests and task spec.", { size: 11 }),
  ];
  for (let t = 0; t <= top; t += 5) body.push(line(fx(t), Y0 - 4, fx(t), Y1), text(fx(t), Y1 + 16, String(t), { anchor: "middle", size: 11 }));
  body.push(text((X0 + X1) / 2, Y1 + 34, "Wrong Patches", { anchor: "middle", size: 11 }));
  patterns.forEach((pattern, pi) => {
    const rowTop = Y0 + pi * ROW;
    body.push(text(X0 - 10, rowTop + 1.5 * BAR + 4, pattern.replaceAll("/", " / "), { anchor: "end", size: 11, color: TEXT }));
    MODELS.forEach(([m], mi) => {
      const v = counts(m)[pattern] ?? 0;
      const y = rowTop + mi * BAR;
      body.push(`<rect x="${X0.toFixed(1)}" y="${y.toFixed(1)}" width="${(fx(v) - X0).toFixed(1)}" height="${BAR - 1}" fill="${SERIES[mi]}"/>`);
      body.push(text(fx(v) + 4, y + BAR - 1.5, String(v), { size: 9 }));
    });
  });
  body.push(...narrowLegend(H - 12));
  const desc = MODELS.map(([m, name]) => `${name}: ${patterns.map((p) => `${p} ${counts(m)[p] ?? 0}`).join(", ")}`).join("; ");
  return svgDocument(W, H, title, `Grouped bars of the 8 verdict patterns on the wrong patches, one bar per model. ${desc}.`, body);
}

function flipPanel(results: Json, x0: number, y0: number, w: number, h: number): string[] {
  const cells = Object.values<Json>(results.new_runs.flip_rate.cells);
  const left = x0 + 40;
  const [, hi] = niceDomain(cells.map((c) => c.repeat_1_vs_2.upper), 0.1, 0, 1);
  const y = (v: number) => y0 + h - (v / hi) * h;
  const out = [text(x0, y0 - 14, "Flip Rate, Repeat 1 Versus 2", { size: 13, color: TEXT, weight: 600 })];
  for (let t = 0; t <= hi + 1e-9; t += 0.1) out.push(line(left, y(t), x0 + w, y(t)), text(left - 6, y(t) + 4, pct(t), { anchor: "end", size: 11 }));
  const group = (x0 + w - left) / RUNGS.length;
  RUNGS.forEach((rung, ri) => {
    const center = left + group * (ri + 0.5);
    out.push(text(center, y0 + h + 18, rung, { anchor: "middle", size: 11, color: TEXT }));
    const reference = cells.find((cell) => cell.rung === rung && cell.label.startsWith(`${rung} `));
    if (reference) out.push(text(center, y0 + h + 32, reference.label.slice(rung.length + 1), { anchor: "middle", size: 10 }));
    MODELS.forEach(([m], mi) => {
      const c = cells.find((cell) => cell.model === m && cell.rung === rung);
      if (!c) return;
      const v: Interval = c.repeat_1_vs_2;
      const cx = center + (mi - 1) * 16;
      out.push(line(cx, y(v.lower), cx, y(v.upper), SERIES[mi], 2, 0.6), marker(mi, cx, y(v.estimate), SERIES[mi]));
    });
  });
  return out;
}

function noiseFloorPanel(results: Json, x0: number, y0: number, w: number, h: number): string[] {
  const floor = results.new_runs.noise_floor;
  const across = floor.contrasts.h4_haiku_tests_vs_read_only;
  const rows: [string, number[]][] = [
    ["read_only repeats", floor.within_rung.read_only.map((p: Json) => p.discordant)],
    ["tests repeats", floor.within_rung.tests.map((p: Json) => p.discordant)],
    ["tests vs read_only", across.pairings.map((p: Json) => p.discordant)],
    ["majority of 3", [across.majority.discordant]],
  ];
  const left = x0 + 116;
  const top = Math.ceil(Math.max(...rows.flatMap(([, v]) => v)) / 5) * 5;
  const fx = (v: number) => left + (v / top) * (x0 + w - left);
  const rowH = h / rows.length;
  const haiku = MODELS.findIndex(([m]) => m === "haiku");
  const out = [text(x0, y0 - 14, "Haiku Discordant Wrong Patches", { size: 13, color: TEXT, weight: 600 })];
  for (let t = 0; t <= top; t += 5) out.push(line(fx(t), y0, fx(t), y0 + h), text(fx(t), y0 + h + 18, String(t), { anchor: "middle", size: 11 }));
  out.push(text((left + x0 + w) / 2, y0 + h + 34, `Of ${floor.wrong} Wrong Patches`, { anchor: "middle", size: 11 }));
  rows.forEach(([name, values], i) => {
    const cy = y0 + rowH * (i + 0.5);
    out.push(text(left - 10, cy + 4, name, { anchor: "end", size: 11, color: TEXT }));
    // Equal counts stack vertically so every pair of runs stays visible.
    for (const v of new Set(values)) {
      const copies = values.filter((x) => x === v).length;
      for (let k = 0; k < copies; k++) out.push(marker(haiku, fx(v), cy + (k - (copies - 1) / 2) * 13, SERIES[haiku]));
    }
  });
  return out;
}

export function flipRateFigure(results: Json): string {
  const cells = Object.values<Json>(results.new_runs.flip_rate.cells);
  const floor = results.new_runs.noise_floor;
  const across = floor.contrasts.h4_haiku_tests_vs_read_only;
  const title = "Verdict Flips Between Repeats and the Haiku Noise Floor";
  const desc = [
    `Flip rate, repeat 1 versus 2: ${cells.map((c) => `${c.label} ${ci(c.repeat_1_vs_2)} (${c.repeat_1_vs_2.k} of ${c.patches})`).join("; ")}`,
    `Haiku discordant wrong patches between its own repeats: read_only ${floor.within_rung.read_only.map((p: Json) => p.discordant).join(", ")}; tests ${floor.within_rung.tests.map((p: Json) => p.discordant).join(", ")}`,
    `between tests and read_only: ${across.pairings.map((p: Json) => p.discordant).join(", ")} over the 9 repeat pairings, ${across.majority.discordant} on the majority verdict`,
  ].join(". ");
  return svgDocument(720, 420, title, `Dot plot of flip rates with 95% Wilson intervals, and a strip of discordant counts. ${desc}.`, [
    text(24, 30, title, { size: 14, color: TEXT, weight: 600 }),
    text(24, 48, "Left: share of patches whose first two runs differ in reject flag. Right: wrong patches only one of two Haiku runs", { size: 12 }),
    text(24, 64, "rejects, one dot per pair of runs, within a rung (the noise floor) or across rungs.", { size: 12 }),
    ...flipPanel(results, 24, 108, 300, 228),
    ...noiseFloorPanel(results, 356, 108, 348, 228),
    ...legend(400, "Whiskers: 95% CI"),
  ]);
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { results: { type: "string" }, out: { type: "string" } } });
  const results = JSON.parse(readFileSync(values.results ?? join(ARTIFACT, "outputs", "results.json"), "utf8"));
  const out = values.out ?? join(ARTIFACT, "figures");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "fig1-ladder.svg"), ladderFigure(results));
  writeFileSync(join(out, "fig2-cost-agreement.svg"), costAgreementFigure(results));
  writeFileSync(join(out, "fig3-transitions.svg"), transitionsFigure(results));
  writeFileSync(join(out, "fig4-flip-rate.svg"), flipRateFigure(results));
}
