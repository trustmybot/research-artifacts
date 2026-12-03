import type { Scored } from "./data.ts";
import {
  cohenKappa,
  fleissKappa,
  mcnemarTwoSided,
  newcombePaired,
  tangoCi,
  tangoNonInferiorityP,
  wilson,
  youdenCi,
  type Interval,
  type PairedTable,
} from "./stats.ts";

export type Rate = { k: number; n: number; rate: number; wilson_95: Interval };

const rate = (k: number, n: number): Rate => ({ k, n, rate: n ? k / n : NaN, wilson_95: wilson(k, n) });

// A wrong patch rejected is a catch; a correct patch rejected is a false alarm.
function counts(units: Scored[]) {
  const wrong = units.filter((u) => u.label === "wrong");
  const correct = units.filter((u) => u.label === "correct");
  return {
    wrong: wrong.length,
    correct: correct.length,
    catches: wrong.filter((u) => u.reject).length,
    falseAlarms: correct.filter((u) => u.reject).length,
  };
}

export type CostSummary = { reviews: number; priced: number; missing: number; total_usd: number; mean_usd: number | null };

function costSummary(units: Scored[]): CostSummary {
  const priced = units.flatMap((u) => (u.cost_usd === null ? [] : [u.cost_usd]));
  const total = priced.reduce((s, x) => s + x, 0);
  return { reviews: units.length, priced: priced.length, missing: units.length - priced.length, total_usd: total, mean_usd: priced.length ? total / priced.length : null };
}

export const metrics = {
  miss_rate: (units: Scored[]): Rate => { const c = counts(units); return rate(c.wrong - c.catches, c.wrong); },
  false_alarm_rate: (units: Scored[]): Rate => { const c = counts(units); return rate(c.falseAlarms, c.correct); },
  catch_rate: (units: Scored[]): Rate => { const c = counts(units); return rate(c.catches, c.wrong); },
  youden_j: (units: Scored[]): Interval => { const c = counts(units); return youdenCi(c.catches, c.wrong, c.falseAlarms, c.correct); },
  balanced_accuracy: (units: Scored[]): number => { const c = counts(units); return (c.catches / c.wrong + (1 - c.falseAlarms / c.correct)) / 2; },
  cost_summary: costSummary,
  cost_per_catch: (units: Scored[]): number | null => { const catches = counts(units).catches; return catches ? costSummary(units).total_usd / catches : null; },
};

// Repeats of one unit are its reject codes across runs, in run order.
export const reducers = {
  majority_vote: (repeats: boolean[][]): boolean[] => repeats.map((codes, i) => {
    const rejects = codes.filter(Boolean).length;
    if (rejects * 2 === codes.length) throw new Error(`majority_vote: unit ${i} has a tie (${rejects} of ${codes.length}); use an odd number of repeats`);
    return rejects * 2 > codes.length;
  }),
  // A unit flips when its repeats do not all agree.
  flip_rate: (repeats: boolean[][]): Rate => {
    const compared = repeats.filter((codes) => codes.length >= 2);
    return rate(compared.filter((codes) => codes.some((x) => x !== codes[0])).length, compared.length);
  },
};

export function pairedTable(first: boolean[], second: boolean[]): PairedTable {
  if (first.length !== second.length) throw new Error(`pairedTable: ${first.length} first codes but ${second.length} second codes`);
  const table = { a: 0, b: 0, c: 0, d: 0 };
  first.forEach((x, i) => {
    const y = second[i];
    if (x && y) table.a++;
    else if (x) table.b++;
    else if (y) table.c++;
    else table.d++;
  });
  return table;
}

const total = (t: PairedTable) => t.a + t.b + t.c + t.d;

export const pairedTests = {
  mcnemar: (t: PairedTable) => mcnemarTwoSided(t.b, t.c),
  newcombe: (t: PairedTable): Interval => newcombePaired(t.a, t.b, t.c, t.d),
  // Non-inferiority of the first condition's flag rate: H0 is first - second <= margin (margin < 0).
  noninferiority: (t: PairedTable, margin: number) => ({ tango_95: tangoCi(t.b, t.c, total(t)), p: tangoNonInferiorityP(t.b, t.c, total(t), margin), margin }),
};

export const agreement = {
  cohen_kappa: (first: boolean[], second: boolean[]) => {
    if (first.length !== second.length) throw new Error(`cohen_kappa: ${first.length} first codes but ${second.length} second codes`);
    return cohenKappa(first.map((x, i) => [x, second[i]]));
  },
  // Each unit's codes across raters; every unit must have the same number of raters.
  fleiss_kappa: (codes: boolean[][]) => {
    const raters = codes[0]?.length ?? 0;
    if (raters < 2 || codes.some((c) => c.length !== raters)) throw new Error("fleiss_kappa: every unit needs the same number of raters, at least 2");
    return fleissKappa(codes.map((c) => c.filter(Boolean).length), raters);
  },
};

export const registries = { metrics, reducers, pairedTests, agreement };
export type RegistryName = keyof typeof registries;

export function lookup<R extends RegistryName>(registry: R, name: string): (typeof registries)[R][keyof (typeof registries)[R]] {
  const entries = registries[registry] as Record<string, unknown>;
  if (!Object.hasOwn(entries, name)) throw new Error(`unknown ${registry} name "${name}"; valid: ${Object.keys(entries).join(", ")}`);
  return entries[name] as (typeof registries)[R][keyof (typeof registries)[R]];
}

export type Group<T> = { key: Record<string, string>; rows: T[] };

// Groups rows by the values of `columns`, in first-seen order.
export function groupBy<T extends Record<string, unknown>>(rows: T[], columns: string[]): Group<T>[] {
  const groups = new Map<string, Group<T>>();
  for (const row of rows) {
    const values = columns.map((c) => {
      if (!(c in row)) throw new Error(`groupBy: a row has no column "${c}"`);
      return String(row[c]);
    });
    const id = JSON.stringify(values);
    let group = groups.get(id);
    if (!group) groups.set(id, (group = { key: Object.fromEntries(columns.map((c, i) => [c, values[i]])), rows: [] }));
    group.rows.push(row);
  }
  return [...groups.values()];
}
