// Figures 1, 3 and 5 of the paper with the cross-family extension added, in the paper's terms.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { INPUTS } from "./inputs.ts";
import { readCsv, sum } from "./lib.ts";
import { ARMS, GRID, MODELS, MUTED, SERIES, SURFACE, TEXT, line, marker, modelLabel, pct, svgDocument, text } from "./svg.ts";

const OUT = join(import.meta.dirname, "svg");
const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const models = json(INPUTS.models);
const shallow = json(INPUTS.shallowPass);
const xf = json(INPUTS.crossFamily);
const xfReviews = readCsv(INPUTS.crossFamilyReviews);
mkdirSync(OUT, { recursive: true });

type Model = (typeof MODELS)[number][0];
type Arm = (typeof ARMS)[number];
const EXT = "#7a5bc8";
const EXT_ORDER = [
  "claude-sonnet-5-5-high", "claude-opus-5-5-max", "gpt-5.6-sol-medium", "gpt-5.6-terra-medium", "gpt-5.6-luna-medium",
  "gpt-5.5-medium", "gemini-4-neon-high", "gemini-4-carbon-medium", "kimi-k3-high", "muse-wonder-1.0-high", "composer-2.5-fast",
];
for (const m of EXT_ORDER) if (!xf.by_model[m]) throw new Error(`cross-family.json has no ${m}`);
const extReviews = xfReviews.length;
const diamond = (x: number, y: number, color = EXT, r = 6) =>
  `<path d="M${x.toFixed(1)},${(y - r - 0.5).toFixed(1)} L${(x + r).toFixed(1)},${y.toFixed(1)} L${x.toFixed(1)},${(y + r + 0.5).toFixed(1)} L${(x - r).toFixed(1)},${y.toFixed(1)} Z" fill="${color}" stroke="${SURFACE}" stroke-width="2"/>`;
const num = (x: number) => (x < 0 ? "\u2212" : "") + Math.abs(x).toFixed(3).replace(/^0\./, ".");
const signed = (x: number) => (x > 0 ? "+" : x < 0 ? "\u2212" : "") + Math.abs(x).toFixed(1);

// Figure 1: the reviewer flowchart, with one row per count for the extension's reviews.
{
  const checked = (value: unknown, where: string): number => {
    if (typeof value !== "number") throw new Error(`missing count at ${where}`);
    return value;
  };
  const shallowCount = (key: string) => (m: Model, a: Arm) => checked(shallow.by_model[m]?.[a]?.[key]?.reviews, `shallow-pass.json ${m}.${a}.${key}`);
  const invalidCount = (m: Model, a: Arm) => sum(Object.values(models.by_model[m].malformed[a]).map((v, i) => checked(v, `models.json ${m}.malformed.${a}[${i}]`)));
  const isToolLight = (r: Record<string, string>) => Number(r.tool_calls) <= 1;
  const isUntested = (r: Record<string, string>) => Number(r.container_test_runs) === 0;
  const isInvalid = (r: Record<string, string>) => r.verdict === "";
  const ext = {
    noThinking: null,
    toolCalls: xfReviews.filter(isToolLight).length,
    noTest: xfReviews.filter(isUntested).length,
    invalid: xfReviews.filter(isInvalid).length,
  };
  // The extension's counts by model, largest first, for the footer.
  const byModel = (hit: (r: Record<string, string>) => boolean) => {
    const items = EXT_ORDER.map((m) => ({ name: xf.by_model[m].name.replace(/, [a-z]+$/, ""), k: xfReviews.filter((r) => r.model === m && hit(r)).length }))
      .filter((e) => e.k > 0)
      .sort((a, b) => b.k - a.k)
      .map((e) => `${e.name} (${e.k})`);
    return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items.join("");
  };
  const extLine = `Extension by model: no test run in ${byModel(isUntested)}; invalid decisions in ${byModel(isInvalid)}.`;
  const perCell = checked(shallow.by_model.opus.low.reviews, "shallow-pass.json opus.low.reviews");
  const steps = [
    { name: "Input", detail: "Issue text and patch commit", notes: [] },
    { name: "Thinking", detail: "May think before acting", notes: [["No Thinking", shallowCount("no_thinking"), ext.noThinking]] },
    { name: "Tools and Tests", detail: "Reads code, runs commands", notes: [["At Most One Tool Call", shallowCount("at_most_one_tool_call"), ext.toolCalls], ["No Test Run", shallowCount("no_test_run"), ext.noTest]] },
    { name: "Decision Read Strictly", detail: "Pass, fail or no decision", notes: [["Invalid Decision", invalidCount, ext.invalid]] },
  ] as const;
  const W = 1100, H = 448, LEFT = 24, BOX_W = 236, GAP = 36, BOX_Y = 76, BOX_H = 60, NOTE_Y = 170, NOTE_H = 112;
  const boxX = (i: number) => LEFT + i * (BOX_W + GAP);
  const title = "How a Reviewer Works and Where Reviews Checked Little or Failed";
  const body = [
    text(LEFT, 30, title, { size: 14, color: TEXT, weight: 600 }),
    text(LEFT, 48, `Main study: reviews at low / medium / high effort, out of ${perCell} per model and effort. Extension: reviews out of its ${extReviews}, one setting per model.`, { size: 12 }),
  ];
  const desc: string[] = [];
  steps.forEach((step, i) => {
    const x = boxX(i);
    body.push(
      `<rect x="${x}" y="${BOX_Y}" width="${BOX_W}" height="${BOX_H}" rx="8" fill="${SURFACE}" stroke="${MUTED}" stroke-width="1.25"/>`,
      text(x + 12, BOX_Y + 25, `${i + 1}. ${step.name}`, { size: 13, color: TEXT, weight: 600 }),
      text(x + 12, BOX_Y + 44, step.detail, { size: 11 }),
    );
    if (i < steps.length - 1) {
      const x1 = x + BOX_W, x2 = boxX(i + 1), y = BOX_Y + BOX_H / 2;
      body.push(line(x1 + 4, y, x2 - 8, y, MUTED, 1.5), `<path d="M${(x2 - 2).toFixed(1)},${y.toFixed(1)} L${(x2 - 10).toFixed(1)},${(y - 4.5).toFixed(1)} L${(x2 - 10).toFixed(1)},${(y + 4.5).toFixed(1)} Z" fill="${MUTED}"/>`);
    }
    step.notes.forEach(([heading, count, extCount], ni) => {
      const y = NOTE_Y + ni * NOTE_H;
      body.push(line(x, y - 18, x + BOX_W, y - 18), text(x, y, heading, { size: 12, color: TEXT, weight: 600 }));
      const parts: string[] = [];
      MODELS.forEach(([m], mi) => {
        const counts = ARMS.map((a) => count(m, a)).join(" / ");
        const rowY = y + 22 + mi * 20;
        body.push(marker(mi, x + 6, rowY - 4, SERIES[mi]), text(x + 18, rowY, modelLabel(m), { size: 12, color: TEXT }), text(x + BOX_W, rowY, counts, { size: 12, color: TEXT, anchor: "end" }));
        parts.push(`${modelLabel(m)} ${counts}`);
      });
      const extY = y + 22 + MODELS.length * 20;
      const extText = extCount === null ? "not recorded" : `${extCount} of ${extReviews}`;
      body.push(diamond(x + 6, extY - 4), text(x + 18, extY, "Extension (Cursor)", { size: 12, color: TEXT }), text(x + BOX_W, extY, extText, { size: 12, color: TEXT, anchor: "end" }));
      desc.push(`${heading} at step ${i + 1}: ${parts.join(", ")}, extension ${extText}`);
    });
  });
  body.push(
    line(LEFT, H - 58, W - LEFT, H - 58),
    text(LEFT, H - 36, extLine, { size: 11 }),
    text(LEFT, H - 18, "No review of the main study hit the $4 cost cap or the 60-minute timeout. Cursor records no thinking for a subagent.", { size: 11 }),
  );
  const flow = `Four steps from left to right: ${steps.map((s, i) => `${i + 1}. ${s.name} (${s.detail.toLowerCase()})`).join(", ")}`;
  writeFileSync(join(OUT, "fig0-reviewer-flowchart.svg"), svgDocument(W, H, title, `${flow}. ${desc.join("; ")}. ${extLine}`, body));
}

// Figure 3: false success, false alarm and the difference in Youden's J from Opus 5.5 at medium, one row per setting.
interface Row { label: string; fs: { k: number; n: number; rate: number; ci: number[] }; fa: { k: number; n: number; rate: number; ci: number[] }; dj: { estimate: number; ci: number[] } | null; draw: (x: number, y: number) => string; color: string }
const rows: (Row | string)[] = ["Main study, Claude Code"];
MODELS.forEach(([m, name], mi) => {
  for (const a of ARMS) {
    const r = models.by_model[m].rates[a];
    const v = m === "opus" && a === "medium" ? null : models.versus_opus_medium[`${m}_${a}`];
    if (v === undefined) throw new Error(`models.json versus_opus_medium has no ${m}_${a}`);
    rows.push({
      label: `${name}, ${a}`,
      fs: r.miss_rate,
      fa: r.false_alarm_rate,
      dj: v && { estimate: v.delta_j, ci: v.delta_j_ci_mover },
      draw: (x, y) => marker(mi, x, y, SERIES[mi]),
      color: SERIES[mi],
    });
  }
});
rows.push("Extension, Cursor subagents");
for (const m of EXT_ORDER) {
  const b = xf.by_model[m];
  rows.push({ label: b.name, fs: b.false_success, fa: b.false_alarm, dj: { estimate: b.versus_paper_opus_medium.delta_j, ci: b.versus_paper_opus_medium.delta_j_ci_mover }, draw: (x, y) => diamond(x, y), color: EXT });
}
{
  const W = 1000, ROW = 21, HEAD = 26, TOP = 136, LABEL_X = 206;
  const onlyN = (ns: number[], what: string) => {
    const distinct = [...new Set(ns)];
    if (distinct.length !== 1) throw new Error(`${what} differ between settings: ${distinct.join(", ")}`);
    return distinct[0];
  };
  const settings = rows.filter((r): r is Row => typeof r !== "string");
  const wrongN = onlyN(settings.map((r) => r.fs.n), "wrong-patch counts");
  const correctN = onlyN(settings.map((r) => r.fa.n), "correct-patch counts");
  const panels = [
    { x0: 222, x1: 448, lo: 0, hi: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1], fmt: pct, heading: "False Success", sub: `Wrong patches accepted (n = ${wrongN})` },
    { x0: 488, x1: 714, lo: 0, hi: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1], fmt: pct, heading: "False Alarm", sub: `Correct patches rejected (n = ${correctN})` },
    { x0: 754, x1: 976, lo: -0.6, hi: 0.4, ticks: [-0.6, -0.4, -0.2, 0, 0.2, 0.4], fmt: signed, heading: "\u0394J vs Opus 5.5, Medium", sub: "Difference in Youden's J, paired" },
  ];
  const ys: number[] = [];
  let y = TOP;
  const body: string[] = [
    text(24, 30, "False Success, False Alarm and Youden's J by Reviewer Setting", { size: 15, color: TEXT, weight: 600 }),
    text(24, 50, "Lower rates are better; for \u0394J, right of the dashed line is better than Opus 5.5 at medium. Whiskers: 95% Wilson intervals for rates, 95% MOVER intervals for \u0394J.", { size: 12 }),
  ];
  const rowGroups: { y: number; group: boolean; row?: Row }[] = [];
  for (const r of rows) {
    if (typeof r === "string") {
      rowGroups.push({ y: y + 6, group: true });
      body.push(text(24, y + 10, r, { size: 13, color: TEXT, weight: 600 }));
      y += HEAD;
    } else {
      rowGroups.push({ y, group: false, row: r });
      ys.push(y);
      y += ROW;
    }
  }
  const bottom = y - ROW / 2 + 6;
  panels.forEach((p) => {
    const fx = (v: number) => p.x0 + ((v - p.lo) / (p.hi - p.lo)) * (p.x1 - p.x0);
    body.push(text(p.x0, TOP - 42, p.heading, { size: 13, color: TEXT, weight: 600 }), text(p.x0, TOP - 26, p.sub, { size: 12 }));
    for (const t of p.ticks) body.push(line(fx(t), TOP - 12, fx(t), bottom), text(fx(t), bottom + 17, p.fmt(t), { anchor: "middle", size: 12 }));
    if (p.lo < 0) body.push(`<line x1="${fx(0).toFixed(1)}" y1="${TOP - 12}" x2="${fx(0).toFixed(1)}" y2="${bottom.toFixed(1)}" stroke="${MUTED}" stroke-width="1" stroke-dasharray="4 3"/>`);
  });
  const desc: string[] = [];
  let shade = 0;
  rowGroups.forEach((g) => {
    if (g.group || !g.row) {
      shade = 0;
      return;
    }
    const r = g.row, cy = g.y;
    if (shade++ % 2 === 1) body.push(`<rect x="24" y="${(cy - ROW / 2).toFixed(1)}" width="${W - 48}" height="${ROW}" fill="${GRID}" fill-opacity="0.35"/>`);
    body.push(text(LABEL_X, cy + 4.5, r.label, { size: 13, color: TEXT, anchor: "end" }));
    const [fsP, faP, djP] = panels;
    const fx = (p: (typeof panels)[number], v: number) => p.x0 + ((Math.max(p.lo, Math.min(p.hi, v)) - p.lo) / (p.hi - p.lo)) * (p.x1 - p.x0);
    for (const [p, m] of [[fsP, r.fs], [faP, r.fa]] as const) body.push(line(fx(p, m.ci[0]), cy, fx(p, m.ci[1]), cy, r.color, 2, 0.55), r.draw(fx(p, m.rate), cy));
    if (r.dj) body.push(line(fx(djP, r.dj.ci[0]), cy, fx(djP, r.dj.ci[1]), cy, r.color, 2, 0.55), r.draw(fx(djP, r.dj.estimate), cy));
    else body.push(text(fx(djP, 0) + 8, cy + 4, "reference", { size: 12 }));
    desc.push(`${r.label}: false success ${r.fs.k} of ${r.fs.n}, false alarm ${r.fa.k} of ${r.fa.n}, \u0394J ${r.dj ? `${num(r.dj.estimate)} [${r.dj.ci.map(num).join(", ")}]` : "reference"}`);
  });
  const H = bottom + 62;
  const legendY = H - 18;
  body.push(
    ...MODELS.flatMap(([m], mi) => [marker(mi, 30 + mi * 215, legendY - 4, SERIES[mi]), text(42 + mi * 215, legendY, modelLabel(m), { size: 13, color: TEXT })]),
    diamond(30 + 3 * 215, legendY - 4), text(42 + 3 * 215, legendY, "Extension setting (exploratory)", { size: 13, color: TEXT }),
  );
  // The rectangles for alternate rows go under everything else.
  const bands = body.filter((s) => s.startsWith("<rect"));
  const rest = body.filter((s) => !s.startsWith("<rect"));
  writeFileSync(join(OUT, "fig1-error-rates.svg"), svgDocument(W, Math.round(H), "False Success, False Alarm and Youden's J by Reviewer Setting", `Dot plot, one row per setting. ${desc.join("; ")}.`, [...bands, ...rest]));
}

// Figure 5: mean cost versus balanced agreement, with the extension's settings beside it, where Cursor reports no cost.
{
  const W = 900, H = 396, X0 = 80, X1 = 630, Y0 = 86, Y1 = 316, PANEL = 662;
  const lo = Math.log10(0.001), hi = Math.log10(0.2);
  const fx = (v: number) => X0 + ((Math.log10(v) - lo) / (hi - lo)) * (X1 - X0);
  const yMin = 0.45, yMax = 0.85;
  const fy = (v: number) => Y1 - ((v - yMin) / (yMax - yMin)) * (Y1 - Y0);
  const body: string[] = [
    text(24, 30, "Mean Cost Versus Balanced Agreement by Reviewer Setting", { size: 14, color: TEXT, weight: 600 }),
    text(24, 48, "Balanced agreement = mean of (1 - false success) and (1 - false alarm). Higher and further left is better. Log cost scale.", { size: 12 }),
  ];
  for (const t of [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2]) body.push(line(fx(t), Y0, fx(t), Y1), text(fx(t), Y1 + 18, `$${t}`, { anchor: "middle", size: 11 }));
  for (const t of [0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]) body.push(line(X0, fy(t), X1, fy(t)), text(X0 - 6, fy(t) + 4, t.toFixed(2), { anchor: "end", size: 11 }), line(PANEL, fy(t), W - 24, fy(t)));
  body.push(`<text x="0" y="0" transform="translate(34 ${fy(0.65).toFixed(1)}) rotate(-90)" font-size="11" fill="${MUTED}" text-anchor="middle">Balanced Agreement</text>`);
  body.push(text((X0 + X1) / 2, Y1 + 36, "Mean Cost per Review (USD, List Price)", { anchor: "middle", size: 11 }));
  const offsets: Record<string, [number, number, string]> = {
    opus_low: [9, 16, "start"], opus_medium: [-6, -10, "end"], opus_high: [9, 16, "start"],
    sonnet_low: [-9, 14, "end"], sonnet_medium: [-23, -2, "end"], sonnet_high: [0, -12, "middle"],
    haiku_low: [-9, 16, "end"], haiku_medium: [9, 16, "start"], haiku_high: [-9, -8, "end"],
  };
  const desc: string[] = [];
  MODELS.forEach(([m, name], mi) => {
    const pts = ARMS.map((a) => ({ a, x: models.by_model[m].cost[a].mean, y: models.by_model[m].rates[a].balanced_accuracy, ci: models.by_model[m].youden[a].ci_mover.map((j: number) => (1 + j) / 2) }));
    body.push(`<polyline points="${pts.map((p) => `${fx(p.x).toFixed(1)},${fy(p.y).toFixed(1)}`).join(" ")}" fill="none" stroke="${SERIES[mi]}" stroke-width="2" stroke-linejoin="round" stroke-opacity="0.7"/>`);
    for (const p of pts) body.push(line(fx(p.x), fy(Math.max(yMin, p.ci[0])), fx(p.x), fy(Math.min(yMax, p.ci[1])), SERIES[mi], 2, 0.45));
    for (const p of pts) {
      const [dx, dy, anchor] = offsets[`${m}_${p.a}`];
      body.push(marker(mi, fx(p.x), fy(p.y), SERIES[mi]), text(fx(p.x) + dx, fy(p.y) + dy, `${p.a} ${p.y.toFixed(3)}`, { size: 11, color: TEXT, anchor }));
      desc.push(`${name} ${p.a}: ${p.y.toFixed(3)} at $${p.x.toFixed(4)}`);
    }
  });
  // The extension: a tick at each setting's balanced agreement, tied to a labeled marker spread apart from its neighbors.
  body.push(text(PANEL, Y0 - 24, "Extension (Cursor)", { size: 12, color: TEXT, weight: 600 }), text(PANEL, Y0 - 10, "No cost reported", { size: 11 }));
  const TICK_X = PANEL + 4, TICK_W = 14, BULLET_X = PANEL + 52, LABEL_X = PANEL + 61, GAP_Y = 13;
  const short = (m: string) => xf.by_model[m].name.replace(/^Claude /, "").replace(/, (medium|high|max|fast)$/, " $1");
  const ext = EXT_ORDER.map((m) => ({ m, y: fy(xf.by_model[m].balanced_agreement), ba: xf.by_model[m].balanced_agreement })).sort((a, b) => a.y - b.y);
  const labelY = ext.map((e) => e.y);
  for (let i = 1; i < labelY.length; i++) labelY[i] = Math.max(labelY[i], labelY[i - 1] + GAP_Y);
  for (let i = labelY.length - 2; i >= 0; i--) labelY[i] = Math.min(labelY[i], labelY[i + 1] - GAP_Y);
  ext.forEach((e, i) => {
    body.push(
      line(TICK_X, e.y, TICK_X + TICK_W, e.y, EXT, 2),
      line(TICK_X + TICK_W + 3, e.y, BULLET_X - 8, labelY[i], MUTED, 0.75, 0.6),
      diamond(BULLET_X, labelY[i], EXT, 4.5),
      text(LABEL_X, labelY[i] + 4, `${short(e.m)} ${e.ba.toFixed(3)}`, { size: 11, color: TEXT }),
    );
    desc.push(`${xf.by_model[e.m].name} (extension): ${e.ba.toFixed(3)}, no cost reported`);
  });
  const legendY = H - 18;
  body.push(
    ...MODELS.flatMap(([m], mi) => [marker(mi, 30 + mi * 175, legendY - 4, SERIES[mi]), text(42 + mi * 175, legendY, modelLabel(m), { size: 12, color: TEXT })]),
    diamond(30 + 3 * 175, legendY - 4), text(42 + 3 * 175, legendY, "Extension setting (exploratory)", { size: 12, color: TEXT }),
    text(W - 24, legendY, "Whiskers: 95% CI", { size: 11, anchor: "end" }),
  );
  writeFileSync(join(OUT, "fig5-models-cost-agreement.svg"), svgDocument(W, H, "Mean Cost Versus Balanced Agreement by Reviewer Setting", desc.join("; "), body));
}
console.log("fig0-reviewer-flowchart.svg, fig1-error-rates.svg, fig5-models-cost-agreement.svg");
