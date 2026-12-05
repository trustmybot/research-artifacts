import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { extract, insideCheckout, type ExtractOptions, type Finding } from "./extract.ts";
import {
  candidatePatch, FINDINGS, fillSlots, mulberry32, officialRow, patchKey, PROMPTS, promptBlock, readMainPatches, REPO, RUN, shuffle,
  type MainPatchPin, type OfficialRow,
} from "./packet-lib.ts";
import { goldLines, type GoldEntry } from "./reference.ts";

export const PASSES = ["T", "M", "C", "A"] as const;
export type Pass = (typeof PASSES)[number];

const PROMPT_FILES: Record<Pass, string> = { T: "T-type.md", M: "M-match.md", C: "C-claim.md", A: "A-accepted.md" };
export const BATCH_SIZE: Record<Pass, number> = { T: 15, M: 15, C: 9, A: 15 };
export const SHUFFLE_SEED: Record<Pass, number> = { T: 20261118, M: 20261119, C: 20261120, A: 20261121 };
export const DECOY_SEED = 20261118;
export const EXPECTED_ITEMS = { T: 232, M: 205, falseAlarms: 27, A: 290 };
const ISSUE_EXCERPT_CHARS = 1400;
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const EFFORT_ORDER = ["low", "medium", "high"];

export interface ReviewRecord {
  review_id: string;
  model: string;
  effort: string;
  instance_id: string;
  agent_id: string;
  label: string;
  rule: string;
  verdict_status: "pass" | "fail" | "malformed";
  feedback: string | null;
  findings: Finding[];
  final_message: string | null;
}

export interface Item { code: string; review: ReviewRecord; isDecoy: boolean; slots: Record<string, string | null> }
export interface Batch { pass: Pass; batch: number; items: Item[] }

export type KeyStatus = "kept" | "fresh" | "dropped";

export interface BlindKeyEntry {
  code: string;
  pass: Pass;
  model: string;
  effort: string;
  instance_id: string;
  agent_id: string;
  label: string;
  rule: string;
  is_decoy: boolean;
  status?: KeyStatus;
}

const rejected = (r: ReviewRecord) => r.verdict_status !== "pass";
const cellOf = (r: ReviewRecord) => `${r.model}|${r.effort}`;
const byCell = (a: string, b: string) => {
  const [ma, ea] = a.split("|");
  const [mb, eb] = b.split("|");
  return (ma < mb ? -1 : ma > mb ? 1 : 0) || EFFORT_ORDER.indexOf(ea) - EFFORT_ORDER.indexOf(eb);
};

export function drawDecoys(falseAlarms: ReviewRecord[], pool: ReviewRecord[], seed = DECOY_SEED): ReviewRecord[] {
  const rand = mulberry32(seed);
  const need = new Map<string, number>();
  for (const r of falseAlarms) need.set(cellOf(r), (need.get(cellOf(r)) ?? 0) + 1);
  return [...need.keys()].sort(byCell).flatMap((cell) => {
    const candidates = pool.filter((r) => cellOf(r) === cell);
    const n = need.get(cell)!;
    if (candidates.length < n) throw new Error(`cell ${cell} has ${candidates.length} wrong-patch rejections, ${n} decoys needed`);
    return shuffle(candidates, rand).slice(0, n);
  });
}

export function selectPasses(records: ReviewRecord[], seed = DECOY_SEED) {
  const T = records.filter(rejected);
  const M = T.filter((r) => r.label === "wrong");
  const falseAlarms = T.filter((r) => r.label === "correct");
  const decoys = drawDecoys(falseAlarms, M, seed);
  const A = records.filter((r) => r.verdict_status === "pass" && r.label === "wrong");
  return { T, M, falseAlarms, decoys, A };
}

const findingLines = (findings: Finding[]) =>
  findings.length === 0 ? "none parsed" : findings.map((f, i) => `[${i + 1}] location: ${f.location} | problem: ${f.problem}`).join("\n");

function itemSlots(pass: Pass, r: ReviewRecord, code: string, patch: string, official: OfficialRow, gold: string | null = null): Record<string, string | null> {
  const feedback = r.feedback?.trim() ? r.feedback : "none parsed";
  const review = { findings: findingLines(r.findings), final_message: r.final_message ?? "not needed" };
  const excerpt = official.problem_statement.slice(0, ISSUE_EXCERPT_CHARS);
  switch (pass) {
    case "T": return { item_code: code, problem_statement_1400: excerpt, candidate_patch: patch, feedback, ...review };
    case "M": return { item_code: code, problem_statement_1400: excerpt, gold_behaviours: gold, candidate_patch: patch, feedback, ...review };
    case "C": return { item_code: code, problem_statement: official.problem_statement, candidate_patch: patch, gold_patch: official.patch, feedback, ...review };
    case "A": return { item_code: code, problem_statement_1400: excerpt, gold_behaviours: gold, candidate_patch: patch, feedback };
  }
}

export interface PacketSources {
  patch: (r: ReviewRecord) => string;
  official: (instanceId: string) => OfficialRow;
}

export function buildBatches(records: ReviewRecord[], sources: PacketSources, expected = EXPECTED_ITEMS) {
  const sets = selectPasses(records);
  const errors: string[] = [];
  const counts = { T: sets.T.length, M: sets.M.length, falseAlarms: sets.falseAlarms.length, A: sets.A.length };
  for (const [name, n] of Object.entries(counts)) {
    const want = expected[name as keyof typeof expected];
    if (n !== want) errors.push(`${n} ${name} items, expected ${want}`);
  }
  if (sets.decoys.length !== sets.falseAlarms.length) errors.push(`${sets.decoys.length} decoys for ${sets.falseAlarms.length} false alarms`);
  const decoyIds = new Set(sets.decoys.map((r) => r.review_id));
  const members: Record<Pass, ReviewRecord[]> = { T: sets.T, M: sets.M, C: [...sets.falseAlarms, ...sets.decoys], A: sets.A };
  const used = new Set<string>();
  const batches: Batch[] = [];
  for (const pass of PASSES) {
    const rand = mulberry32(SHUFFLE_SEED[pass]);
    const order = shuffle(members[pass], rand);
    const newCode = () => {
      for (;;) {
        const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]).join("");
        if (!used.has(code)) { used.add(code); return code; }
      }
    };
    const items = order.map((review) => {
      const code = newCode();
      const isDecoy = pass === "C" && decoyIds.has(review.review_id);
      return { code, review, isDecoy, slots: itemSlots(pass, review, code, sources.patch(review), sources.official(review.instance_id)) };
    });
    for (let at = 0, batch = 1; at < items.length; at += BATCH_SIZE[pass], batch++) {
      batches.push({ pass, batch, items: items.slice(at, at + BATCH_SIZE[pass]) });
    }
  }
  return { errors, batches, counts: { ...counts, decoys: sets.decoys.length } };
}

export function blindKey(batches: Batch[]): BlindKeyEntry[] {
  return batches.flatMap((b) => b.items.map(({ code, review: r, isDecoy }) => ({
    code, pass: b.pass, model: r.model, effort: r.effort, instance_id: r.instance_id, agent_id: r.agent_id, label: r.label, rule: r.rule, is_decoy: isDecoy,
  })));
}

export const batchName = (b: Batch) => `${b.pass}-${String(b.batch).padStart(2, "0")}`;

// Recode mode (issue #295): reuse the prior codes that the current labels and reference behaviours leave valid, and code only the rest.
export const reviewKey = (r: { model: string; effort: string; instance_id: string; agent_id: string }) => `${r.model}|${r.effort}|${r.instance_id}|${r.agent_id}`;

export interface PlannedItem { code: string; review: ReviewRecord; isDecoy: boolean }
export interface PlannedBatch { pass: Pass; batch: number; items: PlannedItem[] }
export interface RecodeCount { kept: number; fresh: number; total: number }

export interface RecodePlan {
  errors: string[];
  key: BlindKeyEntry[];
  batches: PlannedBatch[];
  counts: Record<"T" | "M" | "falseAlarms" | "decoys" | "A", RecodeCount> & { dropped: Record<Pass, number> };
}

const countOf = (items: { fresh: boolean }[]): RecodeCount => {
  const fresh = items.filter((i) => i.fresh).length;
  return { kept: items.length - fresh, fresh, total: items.length };
};

export function planRecode(records: ReviewRecord[], priorKey: BlindKeyEntry[], reference: Record<string, { source: string }>, seed = DECOY_SEED): RecodePlan {
  const errors: string[] = [];
  // A merged key's fresh entries are this plan's own output, so a rerun on the merged key plans the same items.
  const prior = priorKey.filter((e) => e.status !== "fresh");
  const byReview = new Map(records.map((r) => [reviewKey(r), r]));
  const priorBy = new Map<string, BlindKeyEntry>();
  for (const e of prior) {
    const k = `${e.pass}|${reviewKey(e)}`;
    if (priorBy.has(k)) errors.push(`prior key holds pass ${e.pass} review ${reviewKey(e)} twice`);
    priorBy.set(k, e);
    if (!byReview.has(reviewKey(e))) errors.push(`prior key item ${e.code} names review ${reviewKey(e)}, which is not among the reviews`);
  }
  const patchOf = (r: ReviewRecord) => `${r.instance_id}.${r.agent_id}`;
  const sets = { T: records.filter(rejected) } as Record<"T" | "M" | "falseAlarms" | "A", ReviewRecord[]>;
  sets.M = sets.T.filter((r) => r.label === "wrong");
  sets.falseAlarms = sets.T.filter((r) => r.label === "correct");
  sets.A = records.filter((r) => r.verdict_status === "pass" && r.label === "wrong");
  for (const p of new Set([...sets.M, ...sets.A].map(patchOf))) if (!reference[p]) errors.push(`wrong patch ${p} has no reference behaviours`);

  // A pass M or A code holds only while the patch keeps its settled gold; pass T and C codes do not read the gold.
  const reusable = (pass: Pass, r: ReviewRecord) => {
    const e = priorBy.get(`${pass}|${reviewKey(r)}`);
    if (!e) return null;
    if ((pass === "M" || pass === "A") && reference[patchOf(r)]?.source !== "gold") return null;
    return e;
  };

  const mKeys = new Set(sets.M.map(reviewKey));
  const keptDecoys = prior.filter((e) => e.pass === "C" && e.is_decoy && mKeys.has(reviewKey(e))).map((e) => byReview.get(reviewKey(e))!);
  const keptDecoyKeys = new Set(keptDecoys.map(reviewKey));
  const need = new Map<string, number>();
  for (const r of sets.falseAlarms) need.set(cellOf(r), (need.get(cellOf(r)) ?? 0) + 1);
  for (const r of keptDecoys) if (!need.has(cellOf(r))) need.set(cellOf(r), 0);
  const rand = mulberry32(seed);
  const topUp: ReviewRecord[] = [];
  for (const cell of [...need.keys()].sort(byCell)) {
    const have = keptDecoys.filter((r) => cellOf(r) === cell).length;
    const short = need.get(cell)! - have;
    if (short < 0) { errors.push(`cell ${cell} keeps ${have} valid decoys for ${need.get(cell)} false alarms`); continue; }
    if (short === 0) continue;
    const pool = sets.M.filter((r) => cellOf(r) === cell && !keptDecoyKeys.has(reviewKey(r)));
    if (pool.length < short) { errors.push(`cell ${cell} has ${pool.length} wrong-patch rejections left, ${short} decoys needed`); continue; }
    topUp.push(...shuffle(pool, rand).slice(0, short));
  }
  const decoys = [...keptDecoys, ...topUp];

  type Member = { review: ReviewRecord; isDecoy: boolean; prior: BlindKeyEntry | null; fresh: boolean };
  const member = (pass: Pass, review: ReviewRecord, isDecoy = false): Member => {
    const p = reusable(pass, review);
    return { review, isDecoy, prior: p, fresh: !p };
  };
  const members: Record<Pass, Member[]> = {
    T: sets.T.map((r) => member("T", r)),
    M: sets.M.map((r) => member("M", r)),
    C: [...sets.falseAlarms.map((r) => member("C", r)), ...decoys.map((r) => member("C", r, true))],
    A: sets.A.map((r) => member("A", r)),
  };

  const used = new Set(prior.map((e) => e.code));
  const status = new Map<BlindKeyEntry, BlindKeyEntry>();
  const fresh: BlindKeyEntry[] = [];
  const batches: PlannedBatch[] = [];
  const asEntry = (pass: Pass, code: string, r: ReviewRecord, isDecoy: boolean, s: KeyStatus): BlindKeyEntry => ({
    code, pass, model: r.model, effort: r.effort, instance_id: r.instance_id, agent_id: r.agent_id, label: r.label, rule: r.rule, is_decoy: isDecoy, status: s,
  });
  for (const pass of PASSES) {
    for (const m of members[pass]) if (m.prior) status.set(m.prior, asEntry(pass, m.prior.code, m.review, m.isDecoy, "kept"));
    const shuffleRand = mulberry32(SHUFFLE_SEED[pass]);
    const order = shuffle(members[pass].filter((m) => m.fresh), shuffleRand);
    const newCode = () => {
      for (;;) {
        const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[Math.floor(shuffleRand() * CODE_ALPHABET.length)]).join("");
        if (!used.has(code)) { used.add(code); return code; }
      }
    };
    const items = order.map((m) => ({ code: newCode(), review: m.review, isDecoy: m.isDecoy }));
    const lastPrior = Math.ceil(prior.filter((e) => e.pass === pass).length / BATCH_SIZE[pass]);
    for (let at = 0, batch = lastPrior + 1; at < items.length; at += BATCH_SIZE[pass], batch++) {
      const slice = items.slice(at, at + BATCH_SIZE[pass]);
      batches.push({ pass, batch, items: slice });
      fresh.push(...slice.map((i) => asEntry(pass, i.code, i.review, i.isDecoy, "fresh")));
    }
  }
  const key = [
    ...prior.map((e) => {
      const kept = status.get(e);
      if (kept) return kept;
      const r = byReview.get(reviewKey(e));
      return { ...e, label: r?.label ?? e.label, rule: r?.rule ?? e.rule, status: "dropped" as const };
    }),
    ...fresh,
  ];
  const dropped = Object.fromEntries(PASSES.map((p) => [p, key.filter((e) => e.pass === p && e.status === "dropped").length])) as Record<Pass, number>;
  return {
    errors, key, batches,
    counts: {
      T: countOf(members.T), M: countOf(members.M), A: countOf(members.A),
      falseAlarms: countOf(members.C.filter((m) => !m.isDecoy)), decoys: countOf(members.C.filter((m) => m.isDecoy)), dropped,
    },
  };
}

export function buildRecode(records: ReviewRecord[], sources: PacketSources, priorKey: BlindKeyEntry[], reference: Record<string, GoldEntry & { source: string }>) {
  const plan = planRecode(records, priorKey, reference);
  if (plan.errors.length) return { ...plan, batches: [] as Batch[] };
  const batches: Batch[] = plan.batches.map((b) => ({
    pass: b.pass, batch: b.batch,
    items: b.items.map((i) => {
      const gold = b.pass === "M" || b.pass === "A" ? goldLines(reference[`${i.review.instance_id}.${i.review.agent_id}`]) : null;
      return { ...i, slots: itemSlots(b.pass, i.review, i.code, sources.patch(i.review), sources.official(i.review.instance_id), gold) };
    }),
  }));
  return { ...plan, batches };
}

// M and A items wait for the settled gold: their prompts render once every item's gold_behaviours is filled.
export function renderBatch(batch: Batch, codebook: string): string | null {
  const file = readFileSync(join(PROMPTS, PROMPT_FILES[batch.pass]), "utf8");
  if (batch.items.some((i) => Object.values(i.slots).some((v) => v === null))) return null;
  const itemTemplate = promptBlock(file, "Item Template");
  const items = batch.items.map((i) => fillSlots(itemTemplate, i.slots as Record<string, string>)).join("\n\n");
  return fillSlots(promptBlock(file, "Prompt"), { codebook, items });
}

export function loadSources(runs: string, mainPatches: string): PacketSources {
  const pins = readMainPatches(mainPatches);
  const byInstance = new Map<string, MainPatchPin>([...pins.values()].map((p) => [p.instance_id, p]));
  const official = new Map<string, OfficialRow>();
  return {
    patch: (r) => {
      const pin = pins.get(patchKey(r.instance_id, r.agent_id));
      if (!pin) throw new Error(`${r.instance_id}|${r.agent_id} is not in the main patch pins`);
      return candidatePatch(runs, r.instance_id, r.agent_id, pin.patch_sha256);
    },
    official: (instanceId) => {
      if (!official.has(instanceId)) {
        const pin = byInstance.get(instanceId);
        if (!pin) throw new Error(`${instanceId} is not in the main patch pins`);
        official.set(instanceId, officialRow(runs, pin));
      }
      return official.get(instanceId)!;
    },
  };
}

export function writePackets(batches: Batch[], privateOut: string, codebook: string): number {
  let rendered = 0;
  for (const b of batches) {
    const dir = join(privateOut, "batches", b.pass);
    mkdirSync(dir, { recursive: true });
    const record = { pass: b.pass, batch: b.batch, items: b.items.map((i) => ({ code: i.code, slots: i.slots })) };
    writeFileSync(join(dir, `${batchName(b)}.json`), JSON.stringify(record, null, 1) + "\n");
    const prompt = renderBatch(b, codebook);
    if (prompt === null) continue;
    writeFileSync(join(dir, `${batchName(b)}.md`), prompt.endsWith("\n") ? prompt : prompt + "\n");
    rendered++;
  }
  return rendered;
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      runs: { type: "string" },
      vault: { type: "string" },
      "private-out": { type: "string" },
      out: { type: "string" },
      reviews: { type: "string", default: join(RUN, "haiku-vs-opus", "data", "reviews.csv") },
      labels: { type: "string", default: join(RUN, "data", "labels.csv") },
      "main-patches": { type: "string", default: join(REPO, "harness", "checks", "main-patches.json") },
      "prior-key": { type: "string" },
      reference: { type: "string" },
    },
  });
  const recode = values["prior-key"] !== undefined || values.reference !== undefined;
  if (!values.runs || !values.vault || !values["private-out"] || !values.out || (recode && (!values["prior-key"] || !values.reference))) {
    console.error("usage: node packets.ts --runs <runs dir> --vault <vault repo> --private-out <dir outside the repo> --out <data dir> [--prior-key data/blind-key.json --reference data/reference-behaviours.json --labels <labels.csv>]");
    process.exit(2);
  }
  const privateOut = values["private-out"];
  const checkout = insideCheckout(privateOut);
  if (checkout) {
    console.error(`--private-out ${privateOut} is inside the checkout ${checkout}; packets must stay outside the repo`);
    process.exit(2);
  }
  const options: ExtractOptions = { runs: values.runs, vault: values.vault, reviews: values.reviews!, labels: values.labels! };
  const extracted = extract(options);
  if (extracted.errors.length) {
    console.error(extracted.errors.join("\n"));
    process.exit(1);
  }
  const codebook = readFileSync(join(FINDINGS, "codebook.md"), "utf8");
  if (recode) {
    const priorKey = JSON.parse(readFileSync(values["prior-key"]!, "utf8")) as BlindKeyEntry[];
    const reference = JSON.parse(readFileSync(values.reference!, "utf8"));
    let built: ReturnType<typeof buildRecode>;
    try {
      built = buildRecode(extracted.privateRecords as ReviewRecord[], loadSources(values.runs, values["main-patches"]!), priorKey, reference);
    } catch (error) {
      console.error((error as Error).message);
      process.exit(1);
    }
    if (built.errors.length) {
      console.error(built.errors.join("\n"));
      process.exit(1);
    }
    const rendered = writePackets(built.batches, privateOut, codebook);
    mkdirSync(values.out, { recursive: true });
    writeFileSync(join(values.out, "blind-key.json"), JSON.stringify(built.key, null, 1) + "\n");
    const c = built.counts;
    const show = (name: string, n: RecodeCount) => `${name} ${n.fresh} fresh of ${n.total}`;
    const batches = PASSES.map((p) => `${p} ${built.batches.filter((b) => b.pass === p).map(batchName).join(" ") || "none"}`).join("; ");
    console.log(`recode: ${[show("T", c.T), show("M", c.M), show("C false alarms", c.falseAlarms), show("C decoys", c.decoys), show("A", c.A)].join(", ")}`);
    console.log(`dropped: ${PASSES.map((p) => `${p} ${c.dropped[p]}`).join(", ")}; batches: ${batches}; ${rendered} prompts rendered`);
  } else {
    let built: ReturnType<typeof buildBatches>;
    try {
      built = buildBatches(extracted.privateRecords as ReviewRecord[], loadSources(values.runs, values["main-patches"]!));
    } catch (error) {
      console.error((error as Error).message);
      process.exit(1);
    }
    if (built.errors.length) {
      console.error(built.errors.join("\n"));
      process.exit(1);
    }
    const rendered = writePackets(built.batches, privateOut, codebook);
    mkdirSync(values.out, { recursive: true });
    writeFileSync(join(values.out, "blind-key.json"), JSON.stringify(blindKey(built.batches), null, 1) + "\n");
    const perPass = PASSES.map((p) => `${p} ${built.batches.filter((b) => b.pass === p).length}`).join(", ");
    const c = built.counts;
    console.log(`items: T ${c.T}, M ${c.M}, C ${c.falseAlarms} + ${c.decoys} decoys, A ${c.A}; batches: ${perPass}; ${rendered} prompts rendered (M and A wait for the gold)`);
  }
}
