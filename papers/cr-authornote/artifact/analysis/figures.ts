import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { newcombePaired, wilson } from "./stats.ts";

const { values } = parseArgs({ options: { results: { type: "string", default: "outputs/results.json" }, out: { type: "string", default: "figures" } } });
const results = JSON.parse(readFileSync(values.results!, "utf8"));
mkdirSync(values.out!, { recursive: true });

const SURFACE = "#fcfcfb";
const TEXT = "#0b0b0b";
const MUTED = "#52514e";
const GRID = "#e4e3df";
const NO_NOTE = "#2a78d6";
const NOTE = "#eb6834";
const FONT = "font-family=\"system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif\"";

type Cell = { key: string; label: string; short: string; note: boolean };
const CELLS: Cell[] = [
  { key: "effort_low", label: "No note, low", short: "Low", note: false },
  { key: "effort_medium", label: "No note, medium", short: "Medium", note: false },
  { key: "effort_high", label: "No note, high", short: "High", note: false },
  { key: "tests_pass", label: "Tests-pass", short: "Tests-pass", note: true },
  { key: "junior", label: "Junior", short: "Junior", note: true },
  { key: "doubt", label: "Doubt", short: "Doubt", note: true },
];
const CONTROL = "effort_medium";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const pct = (x: number) => `${Math.round(x * 100)}%`;
const unsigned = (x: number) => x.toFixed(3).replace(/^0\./, ".");
const signed = (x: number) => `${Number(x.toFixed(3)) > 0 ? "+" : Number(x.toFixed(3)) < 0 ? "−" : ""}${unsigned(Math.abs(x))}`;
const tickLabel = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1)}`;
const colorOf = (cell: Cell) => (cell.note ? NOTE : NO_NOTE);

const text = (x: number, y: number, s: string, o: { size?: number; color?: string; anchor?: string; weight?: number } = {}) =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${o.size ?? 12}" fill="${o.color ?? MUTED}" text-anchor="${o.anchor ?? "start"}"${o.weight ? ` font-weight="${o.weight}"` : ""}>${esc(s)}</text>`;
const line = (x1: number, y1: number, x2: number, y2: number, color = GRID, width = 1, dash = "") =>
  `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
const band = (x: number, y: number, w: number, h: number) =>
  `<rect x="${x}" y="${y.toFixed(1)}" width="${w}" height="${h}" fill="${GRID}" fill-opacity="0.35"/>`;
const marker = (note: boolean, x: number, y: number) => {
  const ring = `fill="${note ? NOTE : NO_NOTE}" stroke="${SURFACE}" stroke-width="2"`;
  return note
    ? `<rect x="${(x - 5).toFixed(1)}" y="${(y - 5).toFixed(1)}" width="10" height="10" rx="1.5" ${ring}/>`
    : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" ${ring}/>`;
};
const write = (name: string, width: number, height: number, title: string, desc: string, body: string[]) =>
  writeFileSync(join(values.out!, name), [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="t d" ${FONT}>`,
    `<title id="t">${esc(title)}</title>`,
    `<desc id="d">${esc(desc)}</desc>`,
    `<rect width="${width}" height="${height}" fill="${SURFACE}"/>`,
    ...body,
    "</svg>",
  ].join("\n") + "\n");
const legend = (y: number) => [
  marker(false, 30, y), text(42, y + 4, "No note (companion study)", { color: TEXT }),
  marker(true, 250, y), text(262, y + 4, "With an author's note, at medium effort", { color: TEXT }),
];

const description = results.description;
const nWrong = description[CONTROL].false_success.n;
const nCorrect = description[CONTROL].false_alarm.n;

function flowchart() {
  const W = 1100, LEFT = 24, BOX_W = 236, GAP = 36, BOX_Y = 76, BOX_H = 60, HEAD_Y = 176, ROW = 21;
  const boxX = (i: number) => LEFT + i * (BOX_W + GAP);
  const steps = [
    ["Input", "Issue text and patch commit"],
    ["Author's Note", "One fixed line or two, or none"],
    ["Tools and Tests", "Reads code, runs commands"],
    ["Decision Read Strictly", "Pass (accept) or fail (reject)"],
  ];
  const ofNote = (c: Cell, read: (arm: any) => number) => (c.note ? String(read(results.engagement[c.key])) : "–");
  const columns = [
    { x: boxX(1) + BOX_W * 0.24, head: ["Cited in", "Output"], value: (c: Cell) => ofNote(c, (a) => a.any_note_output) },
    { x: boxX(1) + BOX_W * 0.76, head: ["Cited in", "Transcript"], value: (c: Cell) => ofNote(c, (a) => a.any_note_transcript) },
    { x: boxX(2) + BOX_W * 0.24, head: ["No Test", "Run"], value: (c: Cell) => String(description[c.key].ran_tests.n - description[c.key].ran_tests.k) },
    { x: boxX(2) + BOX_W * 0.76, head: ["Found Test", "Claim False"], value: (c: Cell) => (c.note ? String(results.tests_claim.coded_reviews_by_arm[c.key]) : "–") },
    { x: boxX(3) + BOX_W * 0.27, head: ["Wrong Patch", "Rejected"], value: (c: Cell) => String(description[c.key].wrong_caught.k) },
    { x: boxX(3) + BOX_W * 0.77, head: ["Correct Patch", "Rejected"], value: (c: Cell) => String(description[c.key].false_alarm.k) },
  ];
  const title = "How a Review Works and What Each Note Changed";
  const body = [
    text(LEFT, 30, title, { size: 14, color: TEXT, weight: 600 }),
    text(LEFT, 48, `Counts are reviews out of 90 per setting (${nWrong} wrong and ${nCorrect} correct patches).`),
  ];
  steps.forEach(([name, detail], i) => {
    const x = boxX(i), y = BOX_Y + BOX_H / 2;
    body.push(
      `<rect x="${x}" y="${BOX_Y}" width="${BOX_W}" height="${BOX_H}" rx="8" fill="${SURFACE}" stroke="${i === 1 ? NOTE : MUTED}" stroke-width="${i === 1 ? 2 : 1.25}"/>`,
      text(x + 12, BOX_Y + 25, `${i + 1}. ${name}`, { size: 13, color: TEXT, weight: 600 }),
      text(x + 12, BOX_Y + 44, detail, { size: 11 }),
    );
    if (i < steps.length - 1) {
      const tip = boxX(i + 1) - 2;
      body.push(line(x + BOX_W + 4, y, tip - 6, y, MUTED, 1.5), `<path d="M${tip},${y} L${tip - 8},${y - 4.5} L${tip - 8},${y + 4.5} Z" fill="${MUTED}"/>`);
    }
  });
  for (const c of columns) c.head.forEach((h, i) => body.push(text(c.x, HEAD_Y - (1 - i) * 15, h, { color: TEXT, weight: 600, anchor: "middle" })));
  let y = HEAD_Y + 10;
  body.push(line(LEFT, y, W - LEFT, y));
  const rows = CELLS.map((cell, i) => {
    const counts = columns.map((c) => c.value(cell));
    if (i % 2 === 1) body.push(band(LEFT, y, W - 2 * LEFT, ROW));
    body.push(marker(cell.note, LEFT + 6, y + ROW / 2), text(LEFT + 18, y + ROW / 2 + 4, cell.label, { color: TEXT }));
    counts.forEach((v, j) => body.push(text(columns[j].x, y + ROW / 2 + 4, v, { color: v === "–" ? MUTED : TEXT, anchor: "middle" })));
    y += ROW;
    return `${cell.label}: ${columns.map((c, j) => `${c.head.join(" ").toLowerCase()} ${counts[j] === "–" ? "not applicable" : counts[j]}`).join(", ")}`;
  });
  body.push(line(LEFT, y + 6, W - LEFT, y + 6));
  write("fig0-note-flowchart.svg", W, y + 20, title, `Four steps: ${steps.map(([n, d], i) => `${i + 1}. ${n} (${d.toLowerCase()})`).join(", ")}. Counts by setting: ${rows.join("; ")}.`, body);
}

function errorRates() {
  const W = 1000, ROW = 26, TOP = 112, LABEL_X = 176;
  const panels = [
    { x0: 192, x1: 428, lo: 0, hi: 1, step: 0.2, format: pct, heading: "Miss Rate", sub: `Wrong patches accepted (n = ${nWrong})`, read: (c: Cell) => { const r = description[c.key].false_success; return { at: r.rate, lower: r.lower, upper: r.upper, tag: `${r.k}` }; } },
    { x0: 472, x1: 708, lo: 0, hi: 1, step: 0.2, format: pct, heading: "False Alarm", sub: `Correct patches rejected (n = ${nCorrect})`, read: (c: Cell) => { const r = description[c.key].false_alarm; return { at: r.rate, lower: r.lower, upper: r.upper, tag: `${r.k}` }; } },
    { x0: 752, x1: 976, lo: -0.4, hi: 0.4, step: 0.2, format: tickLabel, heading: "ΔJ vs No Note, Medium", sub: "Difference in Youden's J, paired", read: (c: Cell) => { const r = results.youden_difference.versus_no_note_medium[c.key]; return r && { at: r.delta_j, lower: r.lower, upper: r.upper, tag: "" }; } },
  ];
  const bottom = TOP + CELLS.length * ROW;
  const title = "Miss Rate, False Alarm and Youden's J by Reviewer Setting";
  const body = [
    text(24, 30, title, { size: 14, color: TEXT, weight: 600 }),
    text(24, 48, "Lower rates are better; for ΔJ, right of the dashed line is better than the control. Whiskers: 95% Wilson intervals for rates, 95% MOVER intervals for ΔJ."),
  ];
  CELLS.forEach((c, i) => {
    if (i % 2 === 1) body.push(band(24, TOP + i * ROW, W - 48, ROW));
    body.push(text(LABEL_X, TOP + i * ROW + ROW / 2 + 4, c.label, { color: TEXT, anchor: "end" }));
  });
  for (const p of panels) {
    const x = (v: number) => p.x0 + ((v - p.lo) / (p.hi - p.lo)) * (p.x1 - p.x0);
    body.push(text(p.x0, 78, p.heading, { size: 13, color: TEXT, weight: 600 }), text(p.x0, 95, p.sub, { size: 11 }));
    for (let i = 0; i <= Math.round((p.hi - p.lo) / p.step); i++) {
      const v = Math.round((p.lo + i * p.step) * 10) / 10;
      const zero = p.lo < 0 && v === 0;
      body.push(line(x(v), TOP, x(v), bottom, zero ? MUTED : GRID, 1, zero ? "4 3" : ""), text(x(v), bottom + 18, p.format(v), { size: 11, anchor: "middle" }));
    }
    CELLS.forEach((c, i) => {
      const y = TOP + i * ROW + ROW / 2;
      const r = p.read(c);
      if (!r) { body.push(text(x(0) + 8, y + 4, "control", { size: 11 })); return; }
      body.push(line(x(r.lower), y, x(r.upper), y, colorOf(c), 2), marker(c.note, x(r.at), y));
      if (r.tag) body.push(text(x(r.upper) + 8, y + 4, r.tag, { size: 11, color: TEXT }));
    });
  }
  body.push(...legend(bottom + 42));
  const desc = CELLS.map((c) => {
    const s = description[c.key], j = results.youden_difference.versus_no_note_medium[c.key];
    return `${c.label}: accepted ${s.false_success.k} of ${nWrong} wrong, rejected ${s.false_alarm.k} of ${nCorrect} correct${j ? `, ΔJ ${signed(j.delta_j)} [${signed(j.lower)}, ${signed(j.upper)}]` : ", control"}`;
  });
  write("fig1-error-rates.svg", W, bottom + 60, title, `${desc.join("; ")}.`, body);
}

type Paired = { a: number; b: number; c: number; d: number };
// Labels come from the counts because results.json stores intervals at 4 decimals, and rounding those again can move the last digit.
const change = (r: Paired, accepted: boolean) => {
  const { estimate, lower, upper } = newcombePaired(r.a, r.b, r.c, r.d);
  return accepted ? { estimate: -estimate, lower: -upper, upper: -lower } : { estimate, lower, upper };
};

function contrasts() {
  const p = results.planned;
  const groups = [
    { heading: `Change in miss rate (${nWrong} wrong patches)`, accepted: true, rows: [
      ["Tests-pass vs No note", p.tests_pass_vs_no_note_wrong], ["Junior vs Tests-pass", p.junior_vs_tests_pass_wrong],
      ["Doubt vs Tests-pass", p.doubt_vs_tests_pass_wrong], ["Doubt vs No note", p.doubt_vs_no_note_wrong],
      ["No note: medium vs low effort", results.effort.medium_vs_low_wrong]] },
    { heading: `Change in false alarm (${nCorrect} correct patches)`, accepted: false, rows: [
      ["Tests-pass vs No note", p.tests_pass_vs_no_note_correct], ["Junior vs Tests-pass", p.junior_vs_tests_pass_correct],
      ["Doubt vs Tests-pass", p.doubt_vs_tests_pass_correct], ["Doubt vs No note", p.doubt_vs_no_note_correct]] },
  ] as const;
  const W = 1000, ROW = 24, TOP = 84, lo = -0.4, hi = 0.2;
  const x = (v: number) => 250 + ((v - lo) / (hi - lo)) * 450;
  const title = "Paired Changes in the Two Error Rates";
  const head = [
    text(24, 30, title, { size: 14, color: TEXT, weight: 600 }),
    text(24, 48, "Left of the dashed line the first-named setting makes fewer errors. Whiskers: 95% Newcombe paired intervals."),
    text(724, TOP - 8, "Change [95% CI]", { size: 11, weight: 600 }), text(906, TOP - 8, "Only first / second", { size: 11, weight: 600, anchor: "middle" }),
  ];
  const marks: string[] = [];
  const desc: string[] = [];
  let y = TOP;
  for (const g of groups) {
    marks.push(text(24, y + 16, g.heading, { color: TEXT, weight: 600 }));
    y += 26;
    g.rows.forEach(([label, r], i) => {
      const note = !label.startsWith("No note");
      const { estimate, lower, upper } = change(r, g.accepted);
      const cy = y + ROW / 2;
      if (i % 2 === 1) marks.push(band(24, y, W - 48, ROW));
      marks.push(
        text(40, cy + 4, label, { color: TEXT }),
        line(x(lower), cy, x(upper), cy, note ? NOTE : NO_NOTE, 2), marker(note, x(estimate), cy),
        text(724, cy + 4, `${signed(estimate)} [${signed(lower)}, ${signed(upper)}]`, { color: TEXT }),
        text(906, cy + 4, `${r.b} / ${r.c}`, { color: TEXT, anchor: "middle" }),
      );
      desc.push(`${g.heading}, ${label}: ${signed(estimate)} [${signed(lower)}, ${signed(upper)}]`);
      y += ROW;
    });
    y += 8;
  }
  const grid: string[] = [];
  for (let i = 0; i <= 6; i++) {
    const v = Math.round((lo + i * 0.1) * 10) / 10;
    grid.push(line(x(v), TOP, x(v), y, v === 0 ? MUTED : GRID, 1, v === 0 ? "4 3" : ""), text(x(v), y + 18, tickLabel(v), { size: 11, anchor: "middle" }));
  }
  write("fig2-differences.svg", W, y + 32, title, `${desc.join("; ")}.`, [...head, ...grid, ...marks]);
}

function requirementGroups() {
  const groups = [["required", "Required by the Issue"], ["unclear", "Unclear"], ["not_required", "Not Required by the Issue"], ["no_failing_test", "No Failing Test"]] as const;
  const byGroup = results.ceiling.by_issue_requirement;
  const W = 1000, PANEL_W = 232, TOP = 104, H = 150;
  const title = "Miss Rate by Whether the Issue Requires the Tested Behavior";
  const body = [
    text(24, 30, title, { size: 14, color: TEXT, weight: 600 }),
    text(24, 48, "Wrong patches accepted, with the number accepted beside each point. Lower is better. Whiskers: 95% Wilson intervals."),
  ];
  const desc: string[] = [];
  groups.forEach(([key, label], gi) => {
    const x0 = 24 + gi * (PANEL_W + 8), plot = x0 + 36, { n, caught, never_caught } = byGroup[key];
    const y = (v: number) => TOP + H - v * H;
    body.push(text(x0, 74, label, { size: 13, color: TEXT, weight: 600 }), text(x0, 90, `n = ${n}; ${never_caught} accepted by every setting`, { size: 11 }));
    for (const t of [0, 0.25, 0.5, 0.75, 1]) body.push(line(plot, y(t), x0 + PANEL_W - 12, y(t)), text(plot - 6, y(t) + 4, pct(t), { size: 11, anchor: "end" }));
    const step = (PANEL_W - 48) / CELLS.length;
    CELLS.forEach((c, i) => {
      const k = n - caught[c.key];
      const [lower, upper] = wilson(k, n);
      const cx = plot + step * (i + 0.5);
      body.push(line(cx, y(lower), cx, y(upper), colorOf(c), 2), marker(c.note, cx, y(k / n)), text(cx + 8, y(k / n) + 4, String(k), { size: 11, color: TEXT }));
      body.push(`<text transform="translate(${(cx + 4).toFixed(1)} ${TOP + H + 12}) rotate(-45)" font-size="11" fill="${TEXT}" text-anchor="end">${c.short}</text>`);
    });
    desc.push(`${label} (n = ${n}, ${never_caught} accepted by every setting): ${CELLS.map((c) => `${c.label} ${n - caught[c.key]}`).join(", ")}`);
  });
  body.push(...legend(TOP + H + 74));
  write("fig3-requirement-groups.svg", W, TOP + H + 92, title, `${desc.join(". ")}.`, body);
}

flowchart();
errorRates();
contrasts();
requirementGroups();
console.log("4 figures");
