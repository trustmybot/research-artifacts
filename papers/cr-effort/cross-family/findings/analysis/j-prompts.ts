// Writes one private adjudication prompt (frozen prompt J) per coder disagreement that settle.ts needs, with the two codes
// shown as X and Y in a seeded random order recorded beside the prompt, as papers/cr-context/findings/analysis/findings-j-prompts.ts does.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { insideCheckout } from "../../../claude/5.5/findings/analysis/extract.ts";
import { FINDINGS as EFFORT_FINDINGS, fillSlots, mulberry32, PROMPTS, promptBlock } from "../../../claude/5.5/findings/analysis/packet-lib.ts";

export const J_SEED = 20261207;
const PROMPT_FILES: Record<string, string> = { M: "M-match.md", A: "A-accepted.md" };
// settle.ts derives the pass M review level from the settled pair scores, so it is never adjudicated.
const DERIVED: Record<string, string[]> = { M: ["review_level"] };
const ALLOWED_LEAD = "the codes this pass allows, as listed below, for the field named\n";

const { values: args } = parseArgs({ options: { disagreements: { type: "string" }, batches: { type: "string" }, out: { type: "string" }, seed: { type: "string", default: String(J_SEED) } } });
if (!args.disagreements || !args.batches || !args.out) {
  console.error("usage: node j-prompts.ts --disagreements <collect out>/disagreements.json --batches <private batches dir> --out <J dir>/prompts [--seed 20261207]");
  process.exit(2);
}
if (insideCheckout(args.out)) {
  console.error(`--out ${args.out} is inside a checkout; adjudication prompts quote reviews and must stay outside the repo`);
  process.exit(2);
}

const codebook = readFileSync(join(EFFORT_FINDINGS, "codebook.md"), "utf8");
const template = promptBlock(readFileSync(join(PROMPTS, "J-adjudicate.md"), "utf8"), "Prompt");
const passInstructions = (block: string) => {
  const noBook = block.replace(/<codebook>\n\{\{codebook\}\}\n<\/codebook>\n\n/, "");
  const cut = noBook.indexOf("\n\n{{items}}");
  if (cut < 0) throw new Error("no {{items}} in pass prompt");
  return noBook.slice(0, cut);
};
const allowedTable = (md: string) => {
  const lines = md.split("\n");
  const at = lines.indexOf("## Allowed Codes");
  const rows: string[] = [];
  for (let i = at + 1; i < lines.length && !lines[i].startsWith("## "); i++) rows.push(lines[i]);
  return rows.join("\n").trim();
};
const pass = Object.fromEntries(Object.entries(PROMPT_FILES).map(([p, f]) => {
  const md = readFileSync(join(PROMPTS, f), "utf8");
  return [p, { instructions: passInstructions(promptBlock(md, "Prompt")), item: promptBlock(md, "Item Template"), allowed: ALLOWED_LEAD + allowedTable(md) }];
}));

const itemSlots = new Map<string, Record<string, string>>();
for (const p of readdirSync(args.batches)) {
  for (const f of readdirSync(join(args.batches, p)).filter((name) => name.endsWith(".json"))) {
    for (const it of JSON.parse(readFileSync(join(args.batches, p, f), "utf8")).items) itemSlots.set(`${p}.${it.code}`, it.slots);
  }
}

const slug = (field: string) => field.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
const show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));
const rand = mulberry32(Number(args.seed));
const all = JSON.parse(readFileSync(args.disagreements, "utf8")) as Record<string, unknown>[];
const needed = all.filter((d) => !DERIVED[String(d.pass)]?.includes(String(d.field)));
mkdirSync(args.out, { recursive: true });
for (const d of needed) {
  const name = `${d.pass}.${d.item}.${slug(String(d.field))}`;
  const X = rand() < 0.5 ? "A" : "B";
  const Y = X === "A" ? "B" : "A";
  const slots = itemSlots.get(`${d.pass}.${d.item}`);
  if (!slots) throw new Error(`no packet for ${d.pass}.${d.item}`);
  const p = pass[String(d.pass)];
  const prompt = fillSlots(template, {
    codebook, pass_instructions: p.instructions, item: fillSlots(p.item, slots), field: String(d.field), allowed_codes: p.allowed,
    code_x: show(d[`code_${X}`]), why_x: String(d[`why_${X}`] ?? ""), code_y: show(d[`code_${Y}`]), why_y: String(d[`why_${Y}`] ?? ""),
  }).replace('item: "ITEM CODE"', `item: "${d.item}"`);
  writeFileSync(join(args.out, `${name}.md`), prompt.endsWith("\n") ? prompt : prompt + "\n");
  writeFileSync(join(args.out, `${name}.order.json`), JSON.stringify({ pass: d.pass, item: d.item, field: d.field, code_A: d.code_A, code_B: d.code_B, X, Y }) + "\n");
}
console.log(JSON.stringify({ disagreements: all.length, derived_skipped: all.length - needed.length, prompts: needed.length }));
