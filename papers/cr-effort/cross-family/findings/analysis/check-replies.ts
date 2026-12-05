// Checks coder replies batch by batch with cr-effort's collect.ts, and lists the batches whose reply is missing or fails.
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { collectCodes, type Coder } from "../../../claude/5.5/findings/analysis/collect.ts";
import type { BlindKeyEntry } from "../../../claude/5.5/findings/analysis/packets.ts";
import { XF_FINDINGS } from "./packets.ts";

const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" }, key: { type: "string", default: join(XF_FINDINGS, "data", "blind-key.json") } },
});
if (!args.out || positionals.length === 0) {
  console.error("usage: node check-replies.ts --out <private dir> <batch name>...   (e.g. M-01 A-03)");
  process.exit(2);
}
const key = JSON.parse(readFileSync(args.key!, "utf8")) as BlindKeyEntry[];
const report: Record<string, string> = {};
for (const name of positionals) {
  const pass = name.split("-")[0];
  const scratch = join(args.out, "check", name);
  rmSync(scratch, { recursive: true, force: true });
  for (const sub of ["batches", "replies"]) mkdirSync(join(scratch, sub, pass), { recursive: true });
  symlinkSync(join(args.out, "batches", pass, `${name}.json`), join(scratch, "batches", pass, `${name}.json`));
  const missing: Coder[] = [];
  for (const coder of ["A", "B"] as Coder[]) {
    const reply = join(args.out, "replies", pass, `${name}.${coder}.md`);
    if (existsSync(reply)) symlinkSync(reply, join(scratch, "replies", pass, `${name}.${coder}.md`));
    else missing.push(coder);
  }
  const codes = new Set((JSON.parse(readFileSync(join(args.out, "batches", pass, `${name}.json`), "utf8")).items as { code: string }[]).map((i) => i.code));
  const { errors, records } = collectCodes({ replies: join(scratch, "replies"), batches: join(scratch, "batches"), blindKey: key.filter((e) => codes.has(e.code)) });
  const gaps = records.flatMap((r) => (["A", "B"] as Coder[]).filter((c) => r[c] === null).map((c) => `${r.item} missing from ${c}`));
  const both = records.filter((r) => r.A && r.B);
  const agree = pass === "M"
    ? both.filter((r) => r.derived!.A!.review_level === r.derived!.B!.review_level).length
    : both.filter((r) => r.A!.concern === r.B!.concern).length;
  const what = pass === "M" ? "review level" : "concern";
  report[name] = errors.length ? `FAIL ${errors.slice(0, 3).join("; ")}` : gaps.length ? `GAPS ${gaps.join(", ")}` : `ok (${records.length} items; ${what} agrees on ${agree})`;
  rmSync(scratch, { recursive: true, force: true });
}
for (const [name, status] of Object.entries(report)) console.log(`${name}: ${status}`);
if (Object.values(report).some((s) => !s.startsWith("ok"))) process.exit(1);
