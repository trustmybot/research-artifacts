// Builds the private pass M and A coder batches for the cross-family extension's reviews of the wrong patches, with the
// frozen cr-effort RQ6 codebook, prompts and reference behaviours, and writes the blind key, which holds no review text.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { extractVerdict } from "../../../../../harness/transcript.ts";
import { readCsv } from "../../../claude/5.5/analysis/lib.ts";
import { insideCheckout, recoverFindings, type Finding } from "../../../claude/5.5/findings/analysis/extract.ts";
import { FINDINGS as EFFORT_FINDINGS, fillSlots, mulberry32, PROMPTS, promptBlock, REPO, sha256, shuffle } from "../../../claude/5.5/findings/analysis/packet-lib.ts";
import { DEFAULT_REFERENCE, goldLines, referenceKey, type ReferenceEntry } from "../../../claude/5.5/findings/analysis/reference.ts";

export const CROSS_FAMILY = resolve(import.meta.dirname, "..", "..");
export const XF_FINDINGS = resolve(import.meta.dirname, "..");
const VAULT_REF = "origin/cr-effort";
const FINAL_MD = /\/collected\/reviews\/([0-9a-f]{8})\/final\.md$/;

export const PASSES = ["M", "A"] as const;
export type XPass = (typeof PASSES)[number];
const PROMPT_FILES: Record<XPass, string> = { M: "M-match.md", A: "A-accepted.md" };
const BATCH_SIZE: Record<XPass, number> = { M: 15, A: 15 };
export const SHUFFLE_SEED: Record<XPass, number> = { M: 20261205, A: 20261206 };
export const EXPECTED = { reviews: 990, M: 345, A: 216 };
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const ISSUE_EXCERPT_CHARS = 1400;

export interface XReview {
  id: string;
  setting: string;
  effort: string;
  instance_id: string;
  agent_id: string;
  label: string;
  rule: string;
  status: "pass" | "fail" | "malformed";
  feedback: string | null;
  findings: Finding[];
  final_message: string | null;
}

// The Cursor slug fixes the model and its effort; the effort is its last part.
export const effortOf = (setting: string) => setting.slice(setting.lastIndexOf("-") + 1);

const git = (repo: string, args: string[], input?: string) =>
  execFileSync("git", ["-C", repo, ...args], { input, maxBuffer: 2 ** 31, timeout: 300_000 });

function readBlobs(repo: string, specs: string[]): Map<string, string> {
  const out = git(repo, ["cat-file", "--batch"], specs.join("\n") + "\n");
  const blobs = new Map<string, string>();
  let at = 0;
  for (const spec of specs) {
    const eol = out.indexOf(0x0a, at);
    const header = out.subarray(at, eol).toString("utf8");
    at = eol + 1;
    if (header.endsWith(" missing")) throw new Error(`vault has no ${spec}`);
    const size = Number(header.split(" ")[2]);
    blobs.set(spec, out.subarray(at, at + size).toString("utf8"));
    at += size + 1;
  }
  return blobs;
}

export function readReviews(vault: string): XReview[] {
  const rows = readCsv(join(CROSS_FAMILY, "data", "reviews.csv"));
  const labels = new Map(readCsv(join(REPO, "papers/cr-effort/claude/5.5/data/labels.csv")).filter((r) => r.set === "main").map((r) => [`${r.instance_id}|${r.agent_id}`, r]));
  const paths = new Map<string, string>();
  for (const path of git(vault, ["ls-tree", "-r", "--name-only", VAULT_REF]).toString("utf8").split("\n")) {
    const id = path.match(FINAL_MD)?.[1];
    if (!id) continue;
    if (paths.has(id)) throw new Error(`review ${id} has two final.md files in the vault`);
    paths.set(id, path);
  }
  const specs = rows.map((r) => {
    if (!paths.has(r.id)) throw new Error(`review ${r.id} has no final.md in the vault`);
    return `${VAULT_REF}:${paths.get(r.id)}`;
  });
  const blobs = readBlobs(vault, specs);
  return rows.map((r, i) => {
    const label = labels.get(`${r.instance_id}|${r.agent_id}`);
    if (!label) throw new Error(`${r.id}: ${r.instance_id} ${r.agent_id} is not a main patch`);
    const text = blobs.get(specs[i])!;
    const parsed = extractVerdict(text);
    const status = "failure" in parsed ? "malformed" : parsed.verdict;
    if ((r.verdict || "malformed") !== status) throw new Error(`${r.id}: final.md decodes to ${status}, reviews.csv says ${r.verdict || "no verdict"}`);
    if ("failure" in parsed && parsed.failure !== r.verdict_failure) throw new Error(`${r.id}: failure ${parsed.failure} differs from reviews.csv ${r.verdict_failure}`);
    let findings: Finding[] = "failure" in parsed ? recoverFindings(text) : parsed.findings.map((f) => ({ location: f.location, problem: f.problem }));
    if (status === "fail" && findings.length !== Number(r.findings)) throw new Error(`${r.id}: ${findings.length} findings, reviews.csv says ${r.findings}`);
    const message = status === "malformed" && findings.length === 0 ? text : null;
    if (status === "pass") findings = [];
    return {
      id: r.id, setting: r.model, effort: effortOf(r.model), instance_id: r.instance_id, agent_id: r.agent_id, label: label.label, rule: label.rule,
      status, feedback: "failure" in parsed ? null : parsed.feedback, findings, final_message: message,
    };
  });
}

const findingLines = (fs: Finding[]) => (fs.length === 0 ? "none parsed" : fs.map((f, i) => `[${i + 1}] location: ${f.location} | problem: ${f.problem}`).join("\n"));

if (import.meta.main) {
  const { values: args } = parseArgs({
    options: {
      vault: { type: "string" },
      "runs-cache": { type: "string" },
      out: { type: "string" },
      key: { type: "string", default: join(XF_FINDINGS, "data", "blind-key.json") },
    },
  });
  if (!args.vault || !args["runs-cache"] || !args.out) {
    console.error("usage: node packets.ts --vault <vault repo> --runs-cache <runs/cache dir> --out <dir outside the repo> [--key data/blind-key.json]");
    process.exit(2);
  }
  if (insideCheckout(args.out)) {
    console.error(`--out ${args.out} is inside a checkout; packets quote reviews and patches and must stay outside the repo`);
    process.exit(2);
  }
  const reviews = readReviews(args.vault);
  if (reviews.length !== EXPECTED.reviews) throw new Error(`${reviews.length} reviews, expected ${EXPECTED.reviews}`);
  const reference = JSON.parse(readFileSync(DEFAULT_REFERENCE, "utf8")) as Record<string, ReferenceEntry>;
  const pins = new Map<string, Record<string, string>>((JSON.parse(readFileSync(join(REPO, "harness/checks/main-patches.json"), "utf8")) as Record<string, string>[]).map((p) => [`${p.instance_id}|${p.agent_id}`, p]));
  const cache = args["runs-cache"];
  const official = (r: XReview) => {
    const pin = pins.get(`${r.instance_id}|${r.agent_id}`)!;
    const row = JSON.parse(readFileSync(join(cache, r.instance_id, "dataset-row.json"), "utf8"));
    if (sha256(row.patch) !== pin.gold_patch_sha256 || sha256(row.problem_statement) !== pin.problem_statement_sha256) throw new Error(`official pin ${r.instance_id}`);
    return row as { problem_statement: string; patch: string };
  };
  const patch = (r: XReview) => {
    const buf = readFileSync(join(cache, r.instance_id, `${r.agent_id}.diff`));
    if (sha256(buf) !== pins.get(`${r.instance_id}|${r.agent_id}`)!.patch_sha256) throw new Error(`patch pin ${r.id}`);
    return buf.toString("utf8");
  };
  const gold = (r: XReview) => {
    const entry = reference[referenceKey(r.instance_id, r.agent_id)];
    if (!entry?.behaviours.length) throw new Error(`no reference behaviours for ${r.instance_id} ${r.agent_id}`);
    return goldLines(entry);
  };
  const slots = (pass: XPass, r: XReview, code: string): Record<string, string> => {
    const base = { item_code: code, problem_statement_1400: official(r).problem_statement.slice(0, ISSUE_EXCERPT_CHARS), gold_behaviours: gold(r), candidate_patch: patch(r), feedback: r.feedback?.trim() ? r.feedback : "none parsed" };
    return pass === "M" ? { ...base, findings: findingLines(r.findings), final_message: r.final_message ?? "not needed" } : base;
  };

  const wrong = reviews.filter((r) => r.label === "wrong");
  const members: Record<XPass, XReview[]> = { M: wrong.filter((r) => r.status !== "pass"), A: wrong.filter((r) => r.status === "pass") };
  for (const pass of PASSES) if (members[pass].length !== EXPECTED[pass]) throw new Error(`${members[pass].length} pass ${pass} items, expected ${EXPECTED[pass]}`);

  const codebook = readFileSync(join(EFFORT_FINDINGS, "codebook.md"), "utf8");
  const used = new Set<string>((JSON.parse(readFileSync(join(EFFORT_FINDINGS, "data", "blind-key.json"), "utf8")) as { code: string }[]).map((e) => e.code));
  const key: Record<string, unknown>[] = [];
  const batchNames: Record<XPass, string[]> = { M: [], A: [] };
  for (const pass of PASSES) {
    const rand = mulberry32(SHUFFLE_SEED[pass]);
    const order = shuffle(members[pass], rand);
    const newCode = () => {
      for (;;) {
        const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]).join("");
        if (!used.has(code)) { used.add(code); return code; }
      }
    };
    const items = order.map((r) => ({ code: newCode(), r }));
    const file = readFileSync(join(PROMPTS, PROMPT_FILES[pass]), "utf8");
    const itemTemplate = promptBlock(file, "Item Template");
    const promptTemplate = promptBlock(file, "Prompt");
    const dir = join(args.out, "batches", pass);
    mkdirSync(dir, { recursive: true });
    for (let at = 0, b = 1; at < items.length; at += BATCH_SIZE[pass], b++) {
      const name = `${pass}-${String(b).padStart(2, "0")}`;
      const chunk = items.slice(at, at + BATCH_SIZE[pass]).map((i) => ({ ...i, slots: slots(pass, i.r, i.code) }));
      writeFileSync(join(dir, `${name}.json`), JSON.stringify({ pass, batch: b, items: chunk.map((i) => ({ code: i.code, slots: i.slots })) }, null, 1) + "\n");
      const prompt = fillSlots(promptTemplate, { codebook, items: chunk.map((i) => fillSlots(itemTemplate, i.slots)).join("\n\n") });
      writeFileSync(join(dir, `${name}.md`), prompt.endsWith("\n") ? prompt : prompt + "\n");
      batchNames[pass].push(name);
      for (const i of chunk) key.push({ code: i.code, pass, model: i.r.setting, effort: i.r.effort, instance_id: i.r.instance_id, agent_id: i.r.agent_id, label: i.r.label, rule: i.r.rule, is_decoy: false });
    }
  }
  mkdirSync(join(args.key, ".."), { recursive: true });
  writeFileSync(args.key, JSON.stringify(key, null, 1) + "\n");
  writeFileSync(join(args.out, "reviews.jsonl"), wrong.map((r) => JSON.stringify(r)).join("\n") + "\n");
  writeFileSync(join(args.out, "batch-names.json"), JSON.stringify(batchNames) + "\n");
  const malformed = members.M.filter((r) => r.status === "malformed");
  console.log(JSON.stringify({ reviews: reviews.length, M: members.M.length, A: members.A.length, batches: { M: batchNames.M.length, A: batchNames.A.length }, malformed: malformed.length, malformed_no_finding: malformed.filter((r) => r.final_message !== null).length }));
}
