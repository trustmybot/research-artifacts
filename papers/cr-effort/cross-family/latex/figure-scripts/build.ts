// The paper's six figures with the Cursor settings added, in the paper's terms, numbered as in main.tex.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { INPUTS } from "./inputs.ts";
import { median, readCsv, sum } from "./lib.ts";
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

// Figure 1: the reviewer flowchart, with a row of counts for each Claude model and each Cursor setting.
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
  const perCell = checked(shallow.by_model.opus.low.reviews, "shallow-pass.json opus.low.reviews");
  const ofSetting = (m: string) => xfReviews.filter((r) => r.model === m);
  for (const m of EXT_ORDER) if (ofSetting(m).length !== perCell) throw new Error(`${ofSetting(m).length} Cursor reviews of ${m}, not ${perCell}`);
  const steps = [
    { name: "Input", detail: "Issue text and patch commit" },
    { name: "Thinking", detail: "May think before acting" },
    { name: "Tools and Tests", detail: "Reads code, runs commands" },
    { name: "Decision Read Strictly", detail: "Pass, fail or no decision" },
  ];
  const W = 1100, LEFT = 24, BOX_W = 236, GAP = 36, BOX_Y = 76, BOX_H = 60, HEAD_Y = 176, ROW = 15, SECTION = 20;
  const boxX = (i: number) => LEFT + i * (BOX_W + GAP);
  const columns = [
    { step: 1, head: ["No Thinking"], claude: shallowCount("no_thinking"), cursor: null, x: boxX(1) + BOX_W / 2 },
    { step: 2, head: ["At Most One", "Tool Call"], claude: shallowCount("at_most_one_tool_call"), cursor: isToolLight, x: boxX(2) + BOX_W * 0.27 },
    { step: 2, head: ["No Test Run"], claude: shallowCount("no_test_run"), cursor: isUntested, x: boxX(2) + BOX_W * 0.76 },
    { step: 3, head: ["Invalid Decision"], claude: invalidCount, cursor: isInvalid, x: boxX(3) + BOX_W / 2 },
  ];
  const title = "How a Reviewer Works and Where Reviews Checked Little or Failed";
  const bands: string[] = [];
  const body = [
    text(LEFT, 30, title, { size: 14, color: TEXT, weight: 600 }),
    text(LEFT, 48, `Claude Code: reviews at low / medium / high effort, out of ${perCell} per model and effort. Cursor: reviews out of ${perCell} per setting, one effort each.`, { size: 12 }),
  ];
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
  });
  for (const c of columns) c.head.forEach((h, li) => body.push(text(c.x, HEAD_Y - (c.head.length - 1 - li) * 15, h, { size: 12, color: TEXT, weight: 600, anchor: "middle" })));
  body.push(line(boxX(1), HEAD_Y + 10, W - LEFT, HEAD_Y + 10));
  let y = HEAD_Y + 10;
  const desc: string[] = [];
  const row = (label: string, draw: string, values: string[], shade: boolean) => {
    const cy = y + ROW / 2;
    if (shade) bands.push(`<rect x="${LEFT}" y="${y.toFixed(1)}" width="${W - 2 * LEFT}" height="${ROW}" fill="${GRID}" fill-opacity="0.35"/>`);
    body.push(draw, text(LEFT + 18, cy + 4, label, { size: 12, color: TEXT }));
    values.forEach((v, i) => body.push(text(columns[i].x, cy + 4, v, { size: 12, color: v === "\u2013" ? MUTED : TEXT, anchor: "middle" })));
    desc.push(`${label}: ${columns.map((c, i) => `${c.head.join(" ").toLowerCase()} ${values[i] === "\u2013" ? "not recorded" : values[i]}`).join(", ")}`);
    y += ROW;
  };
  body.push(text(LEFT, y + 16, "Claude Code (low / medium / high)", { size: 12, color: MUTED, weight: 600 }));
  y += SECTION;
  MODELS.forEach(([m], mi) => row(modelLabel(m), marker(mi, LEFT + 6, y + ROW / 2, SERIES[mi]), columns.map((c) => ARMS.map((a) => c.claude(m, a)).join(" / ")), mi % 2 === 1));
  body.push(text(LEFT, y + 19, "Cursor subagents", { size: 12, color: MUTED, weight: 600 }));
  y += SECTION + 3;
  EXT_ORDER.forEach((m, i) => row(xf.by_model[m].name, diamond(LEFT + 6, y + ROW / 2), columns.map((c) => (c.cursor ? String(ofSetting(m).filter(c.cursor).length) : "\u2013")), i % 2 === 1));
  const H = y + 46;
  body.push(
    line(LEFT, y + 10, W - LEFT, y + 10),
    text(LEFT, y + 30, `No Claude Code review hit the $4 cost cap or the 60-minute timeout. Cursor records no thinking for a subagent (\u2013); its ${extReviews} reviews are counted by setting.`, { size: 11 }),
  );
  const flow = `Four steps from left to right: ${steps.map((s, i) => `${i + 1}. ${s.name} (${s.detail.toLowerCase()})`).join(", ")}`;
  writeFileSync(join(OUT, "fig0-reviewer-flowchart.svg"), svgDocument(W, H, title, `${flow}. Counts by row: ${desc.join("; ")}.`, [...bands, ...body]));
}

// Figure 2: miss rate, false alarm and the difference in Youden's J from Opus 5.5 at medium, one row per setting.
interface Row { label: string; fs: { k: number; n: number; rate: number; ci: number[] }; fa: { k: number; n: number; rate: number; ci: number[] }; dj: { estimate: number; ci: number[] } | null; draw: (x: number, y: number) => string; color: string }
const rows: (Row | string)[] = ["Claude Code"];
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
rows.push("Cursor subagents");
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
    { x0: 222, x1: 448, lo: 0, hi: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1], fmt: pct, heading: "Miss Rate", sub: `Wrong patches accepted (n = ${wrongN})` },
    { x0: 488, x1: 714, lo: 0, hi: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1], fmt: pct, heading: "False Alarm", sub: `Correct patches rejected (n = ${correctN})` },
    { x0: 754, x1: 976, lo: -0.6, hi: 0.4, ticks: [-0.6, -0.4, -0.2, 0, 0.2, 0.4], fmt: signed, heading: "\u0394J vs Opus 5.5, Medium", sub: "Difference in Youden's J, paired" },
  ];
  const ys: number[] = [];
  let y = TOP;
  const body: string[] = [
    text(24, 30, "Miss Rate, False Alarm and Youden's J by Reviewer Setting", { size: 15, color: TEXT, weight: 600 }),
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
    desc.push(`${r.label}: misses ${r.fs.k} of ${r.fs.n}, false alarms ${r.fa.k} of ${r.fa.n}, \u0394J ${r.dj ? `${num(r.dj.estimate)} [${r.dj.ci.map(num).join(", ")}]` : "reference"}`);
  });
  const H = bottom + 62;
  const legendY = H - 18;
  body.push(
    ...MODELS.flatMap(([m], mi) => [marker(mi, 30 + mi * 215, legendY - 4, SERIES[mi]), text(42 + mi * 215, legendY, modelLabel(m), { size: 13, color: TEXT })]),
    diamond(30 + 3 * 215, legendY - 4), text(42 + 3 * 215, legendY, "Cursor setting (exploratory)", { size: 13, color: TEXT }),
  );
  // The rectangles for alternate rows go under everything else.
  const bands = body.filter((s) => s.startsWith("<rect"));
  const rest = body.filter((s) => !s.startsWith("<rect"));
  writeFileSync(join(OUT, "fig1-error-rates.svg"), svgDocument(W, Math.round(H), "Miss Rate, False Alarm and Youden's J by Reviewer Setting", `Dot plot, one row per setting. ${desc.join("; ")}.`, [...bands, ...rest]));
}

// Figure 5: mean cost versus balanced accuracy, with the Cursor settings beside it, where Cursor reports no cost.
{
  const W = 900, H = 396, X0 = 80, X1 = 630, Y0 = 86, Y1 = 316, PANEL = 662;
  const lo = Math.log10(0.001), hi = Math.log10(0.2);
  const fx = (v: number) => X0 + ((Math.log10(v) - lo) / (hi - lo)) * (X1 - X0);
  const yMin = 0.45, yMax = 0.85;
  const fy = (v: number) => Y1 - ((v - yMin) / (yMax - yMin)) * (Y1 - Y0);
  const body: string[] = [
    text(24, 30, "Mean Cost Versus Balanced Accuracy by Reviewer Setting", { size: 14, color: TEXT, weight: 600 }),
    text(24, 48, "Balanced accuracy = mean of (1 - miss rate) and (1 - false alarm). Higher and further left is better. Log cost scale.", { size: 12 }),
  ];
  for (const t of [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2]) body.push(line(fx(t), Y0, fx(t), Y1), text(fx(t), Y1 + 18, `$${t}`, { anchor: "middle", size: 11 }));
  for (const t of [0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]) body.push(line(X0, fy(t), X1, fy(t)), text(X0 - 6, fy(t) + 4, t.toFixed(2), { anchor: "end", size: 11 }), line(PANEL, fy(t), W - 24, fy(t)));
  body.push(`<text x="0" y="0" transform="translate(34 ${fy(0.65).toFixed(1)}) rotate(-90)" font-size="11" fill="${MUTED}" text-anchor="middle">Balanced Accuracy</text>`);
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
  // Cursor: a tick at each setting's balanced accuracy, tied to a labeled marker spread apart from its neighbors.
  body.push(text(PANEL, Y0 - 24, "Cursor", { size: 12, color: TEXT, weight: 600 }), text(PANEL, Y0 - 10, "No cost reported", { size: 11 }));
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
    desc.push(`${xf.by_model[e.m].name} (Cursor): ${e.ba.toFixed(3)}, no cost reported`);
  });
  const legendY = H - 18;
  body.push(
    ...MODELS.flatMap(([m], mi) => [marker(mi, 30 + mi * 175, legendY - 4, SERIES[mi]), text(42 + mi * 175, legendY, modelLabel(m), { size: 12, color: TEXT })]),
    diamond(30 + 3 * 175, legendY - 4), text(42 + 3 * 175, legendY, "Cursor setting (exploratory)", { size: 12, color: TEXT }),
    text(W - 24, legendY, "Whiskers: 95% CI", { size: 11, anchor: "end" }),
  );
  writeFileSync(join(OUT, "fig5-models-cost-agreement.svg"), svgDocument(W, H, "Mean Cost Versus Balanced Accuracy by Reviewer Setting", desc.join("; "), body));
}
// Figures 3 and 4: thinking, turns and tool calls, and cost and wall time, per review, one row per setting. Cursor reports
// no thinking tokens or cost for a subagent, so those panels hold the Claude Code rows only.
{
  const mainReviews = readCsv(INPUTS.mainReviews);
  interface WorkRow { lead: string | null; label: string; color: string; cursor: boolean; reviews: Record<string, string>[]; gm: number | null; where: string }
  const workRows: WorkRow[] = [
    ...MODELS.flatMap(([m, name], mi) => ARMS.map((a, ai) => ({
      lead: ai === 0 ? name : null, label: a, color: SERIES[mi], cursor: false,
      reviews: mainReviews.filter((r) => r.model === m && r.effort === a), gm: models.by_model[m].cost[a].geometric_mean as number, where: `${m} ${a}`,
    }))),
    ...EXT_ORDER.map((m) => ({ lead: null, label: xf.by_model[m].name as string, color: EXT, cursor: true, reviews: xfReviews.filter((r) => r.model === m), gm: null, where: m })),
  ];
  for (const r of workRows) if (r.reviews.length !== 90) throw new Error(`${r.reviews.length} reviews for ${r.where}, not 90`);
  const field = (r: WorkRow, name: string, scale = 1, min = 0) => r.reviews.map((x, i) => {
    const v = Number(x[name]);
    if (x[name] === undefined || x[name].trim() === "" || !Number.isFinite(v) || v < min) throw new Error(`bad ${name} "${x[name]}" at ${r.where} row ${i}`);
    return v * scale;
  });
  interface Panel { heading: string; sub: string; x0: number; x1: number; log1p?: boolean; lo: number; hi: number; ticks: number[]; fmt: (v: number) => string; values: (r: WorkRow) => number[] | null; center: (r: WorkRow, v: number[]) => number; missing?: string; column?: { x: number; head: string; fmt: (v: number) => string } }
  const ROW = 11, GROUP_GAP = 3, SECTION = 16, W = 1000, LABEL_X = 200;
  const draw = (file: string, title: string, subtitle: string, panels: Panel[]) => {
    const TOP = 92;
    const body: string[] = [text(24, 26, title, { size: 14, color: TEXT, weight: 600 }), text(24, 44, subtitle, { size: 12 })];
    const layout: { r: WorkRow; cy: number }[] = [];
    let y = TOP;
    body.push(text(24, y + 12, "Claude Code", { size: 12, color: MUTED, weight: 600 }));
    y += SECTION;
    workRows.forEach((r, i) => {
      if (r.cursor && !workRows[i - 1].cursor) {
        y += GROUP_GAP;
        body.push(text(24, y + 12, "Cursor subagents", { size: 12, color: MUTED, weight: 600 }));
        y += SECTION;
      } else if (r.lead && i > 0) y += GROUP_GAP;
      layout.push({ r, cy: y + ROW / 2 });
      y += ROW;
    });
    const bottom = y + 2;
    const cursorRows = layout.filter((l) => l.r.cursor);
    const desc: string[] = [];
    for (const p of panels) {
      const pos = (v: number) => (p.log1p ? Math.log10(1 + v) : Math.log10(v));
      const fx = (v: number) => p.x0 + ((pos(v) - pos(p.lo)) / (pos(p.hi) - pos(p.lo))) * (p.x1 - p.x0);
      body.push(text(p.x0, TOP - 28, p.heading, { size: 13, color: TEXT, weight: 600 }), text(p.x0, TOP - 13, p.sub, { size: 11 }));
      for (const t of p.ticks) body.push(line(fx(t), TOP - 4, fx(t), bottom), text(fx(t), bottom + 15, p.fmt(t), { anchor: "middle", size: 11 }));
      if (p.column) body.push(text(p.column.x, TOP - 13, p.column.head, { size: 11, anchor: "end" }));
      for (const { r, cy } of layout) {
        const v = p.values(r);
        if (!v) continue;
        for (const x of v) if (x < p.lo || x > p.hi) throw new Error(`${p.heading} value ${x} of ${r.where} outside ${p.lo} to ${p.hi}`);
        v.forEach((x, j) => body.push(`<circle cx="${fx(x).toFixed(1)}" cy="${(cy + (((j * 0.6180339887) % 1) - 0.5) * (ROW - 5)).toFixed(1)}" r="1.7" fill="${r.color}" fill-opacity="0.45"/>`));
        const c = p.center(r, v);
        body.push(line(fx(c), cy - ROW / 2 + 1.5, fx(c), cy + ROW / 2 - 1.5, SURFACE, 4.5), line(fx(c), cy - ROW / 2 + 1.5, fx(c), cy + ROW / 2 - 1.5, TEXT, 2));
        if (p.column) body.push(text(p.column.x, cy + 4, p.column.fmt(c), { size: 11, color: TEXT, anchor: "end" }));
        desc.push(`${r.lead ?? ""}${r.lead ? " " : ""}${r.label} ${p.heading.toLowerCase()} ${p.column ? p.column.fmt(c) : c}`);
      }
      if (p.missing && cursorRows.length) {
        const mid = (cursorRows[0].cy + cursorRows[cursorRows.length - 1].cy) / 2;
        body.push(text((p.x0 + p.x1) / 2, mid + 4, p.missing, { size: 11, anchor: "middle" }));
      }
    }
    for (const { r, cy } of layout) {
      if (r.lead) body.push(text(24, cy + 4, r.lead, { size: 12, color: r.color, weight: 600 }));
      body.push(text(LABEL_X, cy + 4, r.label, { size: 12, color: TEXT, anchor: "end" }));
    }
    const H = bottom + 20;
    writeFileSync(join(OUT, file), svgDocument(W, H, title, `Strip plots, one row per setting. ${desc.join("; ")}.`, body));
  };
  const medianOf = (_: WorkRow, v: number[]) => median(v);
  const plain = (v: number) => (v >= 1000 ? v.toLocaleString("en-US") : String(v));
  draw("fig6-thinking-tokens.svg", "Thinking, Turns and Tool Calls per Review by Setting",
    "Each dot is one review; the dark bar is the median. Log scales; a review with no thinking sits at 0.",
    [
      { heading: "Thinking Tokens", sub: "Log of 1 + tokens", x0: 214, x1: 446, log1p: true, lo: 0, hi: 31623, ticks: [0, 10, 100, 1000, 10000], fmt: plain, values: (r) => (r.cursor ? null : field(r, "thinking_tokens")), center: medianOf, missing: "Cursor reports no thinking tokens" },
      { heading: "Turns", sub: "Assistant turns", x0: 478, x1: 710, lo: 1.6, hi: 80, ticks: [2, 5, 10, 20, 50], fmt: plain, values: (r) => field(r, r.cursor ? "assistant_turns" : "turns", 1, 1), center: medianOf },
      { heading: "Tool Calls", sub: "Calls to any tool", x0: 742, x1: 974, lo: 0.8, hi: 130, ticks: [1, 3, 10, 30, 100], fmt: plain, values: (r) => field(r, "tool_calls", 1, 1), center: medianOf },
    ],
    );
  draw("fig2-models-cost.svg", "Cost and Wall Time per Review by Setting",
    "Each dot is one review; the dark bar is the geometric mean for cost and the median for wall time. Log scales.",
    [
      { heading: "Cost per Review", sub: "USD, list price", x0: 214, x1: 534, lo: 0.0006, hi: 1, ticks: [0.001, 0.01, 0.1, 1], fmt: (v) => `$${v}`, values: (r) => (r.cursor ? null : field(r, "cost_usd", 1, Number.MIN_VALUE)), center: (r) => r.gm!, missing: "Cursor reports no cost", column: { x: 610, head: "Geometric mean", fmt: (v) => `$${v.toFixed(4)}` } },
      { heading: "Wall Time per Review", sub: "Minutes", x0: 642, x1: 914, lo: 0.05, hi: 40, ticks: [0.1, 0.3, 1, 3, 10, 30], fmt: plain, values: (r) => (r.cursor ? field(r, "wall_s", 1 / 60, 1) : field(r, "wall_ms", 1 / 60000, 1)), center: medianOf, column: { x: 976, head: "Median", fmt: (v) => v.toFixed(2) } },
    ],
    );
}

// Figure 6: the wrong patches of each setting by the coded outcome of its review, as ../../../claude/5.5/analysis/figures.ts draws it.
{
  const mainFindings = json(INPUTS.mainFindings);
  const extFindings = json(INPUTS.crossFamilyFindings);
  const OUTCOMES = [
    { key: "rejected_named", label: "Rejected, defect named", fill: SERIES[0], ink: SURFACE },
    { key: "rejected_partial", label: "Rejected, partly named", fill: "#9cc3ef", ink: TEXT },
    { key: "rejected_other", label: "Rejected for another reason", fill: SERIES[1], ink: TEXT },
    { key: "accepted_seen", label: "Accepted, defect named in feedback", fill: SERIES[2], ink: TEXT },
    { key: "accepted_not_named", label: "Accepted, defect not named", fill: "#d6d4ce", ink: TEXT },
  ] as const;
  type Outcomes = Record<(typeof OUTCOMES)[number]["key"], number>;
  const TITLE = "Why Each Reviewer Rejected or Accepted the Wrong Patches";
  const LEFT = 190, RIGHT = 730, BAR = 12, GAP = 2, GROUP_GAP = 8, MIN_LABEL = 12;
  const width = RIGHT + 30;
  const scale = (x: number) => LEFT + x * (RIGHT - LEFT);
  const total = (o: Outcomes) => OUTCOMES.reduce((s, { key }) => s + o[key], 0);
  for (const m of EXT_ORDER) if (!extFindings.by_setting[m]) throw new Error(`cross-family findings have no ${m}`);
  const sections = [
    { heading: "Claude Code", groups: MODELS.map(([m, name]) => ARMS.map((a, i) => ({ label: a, lead: i === 0 ? name : null, outcomes: mainFindings.by_model[m][a].patch_outcomes as Outcomes }))) },
    { heading: "Cursor subagents", groups: [EXT_ORDER.map((m) => ({ label: extFindings.by_setting[m].name as string, lead: null, outcomes: extFindings.by_setting[m].patch_outcomes as Outcomes }))] },
  ];
  const totals = [...new Set(sections.flatMap((s) => s.groups.flat().map((r) => total(r.outcomes))))];
  if (totals.length !== 1) throw new Error(`The coded-outcome bars cover different numbers of wrong patches: ${totals.join(", ")}`);
  const patches = totals[0];
  const body: string[] = [
    text(24, 30, TITLE, { size: 14, color: TEXT, weight: 600 }),
    text(24, 48, `Each bar is one reviewer setting: the ${patches} wrong patches by what the review did.`, { size: 12 }),
  ];
  let lx = 24, ly = 72;
  for (const o of OUTCOMES) {
    const w = 18 + o.label.length * 6.4;
    if (lx + w > width - 20) { lx = 24; ly += 18; }
    body.push(`<rect x="${lx}" y="${ly - 9}" width="10" height="10" rx="2" fill="${o.fill}"/>`, text(lx + 14, ly, o.label, { size: 11, color: TEXT }));
    lx += w + 12;
  }
  let y = ly + 30;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) body.push(text(scale(t), y - 6, pct(t), { anchor: "middle", size: 11 }));
  const top = y;
  const desc: string[] = [];
  for (const section of sections) {
    body.push(text(24, y + 12, section.heading, { size: 12, color: MUTED, weight: 600 }));
    y += 20;
    for (const group of section.groups) {
      for (const row of group) {
        if (row.lead) body.push(text(24, y + BAR / 2 + 4, row.lead, { size: 12, color: TEXT, weight: 600 }));
        body.push(text(LEFT - 10, y + BAR / 2 + 4, row.label, { anchor: "end", size: 12, color: TEXT }));
        let acc = 0;
        for (const o of OUTCOMES) {
          const x0 = scale(acc / patches), x1 = scale((acc + row.outcomes[o.key]) / patches);
          acc += row.outcomes[o.key];
          if (x1 <= x0) continue;
          body.push(`<rect x="${x0.toFixed(1)}" y="${y}" width="${(x1 - x0).toFixed(1)}" height="${BAR}" fill="${o.fill}" stroke="${SURFACE}" stroke-width="1"/>`);
          if (x1 - x0 >= MIN_LABEL) body.push(text((x0 + x1) / 2, y + BAR / 2 + 4, String(row.outcomes[o.key]), { anchor: "middle", size: 11, color: o.ink }));
        }
        desc.push(`${row.lead ? `${row.lead} ` : ""}${row.label}: ${OUTCOMES.map((o) => `${row.outcomes[o.key]} ${o.label.toLowerCase()}`).join(", ")}.`);
        y += BAR + GAP;
      }
      y += GROUP_GAP - GAP;
    }
  }
  body.splice(1, 0, line(LEFT, top, LEFT, y - GROUP_GAP + GAP, GRID), line(RIGHT, top, RIGHT, y - GROUP_GAP + GAP, GRID));
  writeFileSync(join(OUT, "fig7-right-reason.svg"), svgDocument(width, y + 10, TITLE, `100% stacked bars over the ${patches} wrong patches per setting. ${desc.join(" ")}`, body));
}
console.log("fig0-reviewer-flowchart.svg, fig1-error-rates.svg, fig6-thinking-tokens.svg, fig2-models-cost.svg, fig5-models-cost-agreement.svg, fig7-right-reason.svg");
