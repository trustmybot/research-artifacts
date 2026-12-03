export type Interval = { estimate: number; lower: number; upper: number };

// Paired 2x2 table of a binary flag under two conditions: a both flag, b only the first, c only the second, d neither.
export type PairedTable = { a: number; b: number; c: number; d: number };

export function phi(z: number): number {
  if (z === Infinity) return 1;
  if (z === -Infinity) return 0;
  const x = -z / Math.SQRT2;
  const t = 1 / (1 + 0.5 * Math.abs(x));
  const y = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  const erfc = x >= 0 ? y : 2 - y;
  return 0.5 * erfc;
}

// Acklam's rational approximation, refined by one Halley step against phi.
export function normalQuantile(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  let x: number;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - lo) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const e = phi(x) - p;
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
  return x - u / (1 + (x * u) / 2);
}

export const Z975 = normalQuantile(0.975);

export function wilson(k: number, n: number, z = Z975): Interval {
  if (n === 0) return { estimate: NaN, lower: NaN, upper: NaN };
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return { estimate: p, lower: Math.max(0, centre - half), upper: Math.min(1, centre + half) };
}

function logChoose(n: number, k: number): number {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}

export function binomPmf(k: number, n: number, p = 0.5): number {
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  return Math.exp(logChoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

export type McNemarP = { exact_p: number; mid_p: number };

export function mcnemarOneSided(favoured: number, against: number): McNemarP {
  const n = favoured + against;
  if (n === 0) return { exact_p: 1, mid_p: 1 };
  let upper = 0;
  for (let k = favoured; k <= n; k++) upper += binomPmf(k, n);
  return { exact_p: Math.min(1, upper), mid_p: Math.min(1, upper - 0.5 * binomPmf(favoured, n)) };
}

export function mcnemarTwoSided(b: number, c: number): McNemarP {
  const n = b + c;
  if (n === 0) return { exact_p: 1, mid_p: 1 };
  const k = Math.min(b, c);
  let tail = 0;
  for (let i = 0; i <= k; i++) tail += binomPmf(i, n);
  const exact = Math.min(1, 2 * tail);
  const mid = b === c ? 1 - binomPmf(k, n) : Math.min(1, 2 * (tail - 0.5 * binomPmf(k, n)));
  return { exact_p: exact, mid_p: mid };
}

// Power of the two-sided exact McNemar test with n pairs, a discordance rate and a paired difference effect.
export function mcnemarPower(n: number, discordance: number, effect: number, alpha = 0.05): number {
  const q = 0.5 + effect / (2 * discordance);
  let total = 0;
  for (let D = 0; D <= n; D++) {
    const pD = binomPmf(D, n, discordance);
    if (pD < 1e-15) continue;
    let reject = 0;
    for (let b = 0; b <= D; b++) if (mcnemarTwoSided(b, D - b).exact_p <= alpha) reject += binomPmf(b, D, q);
    total += pD * reject;
  }
  return total;
}

// Newcombe (1998) method 10: difference of paired proportions, first minus second.
export function newcombePaired(a: number, b: number, c: number, d: number, z = Z975): Interval {
  const n = a + b + c + d;
  const p1 = (a + b) / n;
  const p2 = (a + c) / n;
  const first = wilson(a + b, n, z);
  const second = wilson(a + c, n, z);
  const margins = (a + b) * (c + d) * (a + c) * (b + d);
  let numerator = a * d - b * c;
  if (numerator > 0) numerator = Math.max(numerator - n / 2, 0);
  const corr = margins === 0 ? 0 : numerator / Math.sqrt(margins);
  const est = p1 - p2;
  const dl = Math.sqrt(Math.max(0, (p1 - first.lower) ** 2 - 2 * corr * (p1 - first.lower) * (second.upper - p2) + (second.upper - p2) ** 2));
  const du = Math.sqrt(Math.max(0, (first.upper - p1) ** 2 - 2 * corr * (first.upper - p1) * (p2 - second.lower) + (p2 - second.lower) ** 2));
  return { estimate: est, lower: est - dl, upper: est + du };
}

// MOVER (Zou & Donner, 2008) interval for the difference of two independent estimates.
function moverDifference(x: Interval, y: Interval): Interval {
  const estimate = x.estimate - y.estimate;
  return {
    estimate,
    lower: estimate - Math.sqrt((x.estimate - x.lower) ** 2 + (y.upper - y.estimate) ** 2),
    upper: estimate + Math.sqrt((x.upper - x.estimate) ** 2 + (y.estimate - y.lower) ** 2),
  };
}

// Youden J = catch rate - false-alarm rate, with Wilson intervals on each combined by MOVER.
export function youdenCi(catches: number, wrong: number, falseAlarms: number, correct: number, z = Z975): Interval {
  return moverDifference(wilson(catches, wrong, z), wilson(falseAlarms, correct, z));
}

// Paired difference in Youden J (first minus second condition): a Newcombe paired CI per stratum (catches on wrong
// patches, false alarms on correct ones) combined by MOVER, as the cr-repo and cr-tests preregistrations specify.
export function stratifiedPairedYoudenDiff(wrong: PairedTable, correct: PairedTable, z = Z975): Interval {
  return moverDifference(newcombePaired(wrong.a, wrong.b, wrong.c, wrong.d, z), newcombePaired(correct.a, correct.b, correct.c, correct.d, z));
}

export function tangoStatistic(x12: number, x21: number, n: number, delta: number): number {
  const A = 2 * n;
  const B = -x12 - x21 + (2 * n - x12 + x21) * delta;
  const C = -x21 * delta * (1 - delta);
  const q21 = (Math.sqrt(Math.max(0, B * B - 4 * A * C)) - B) / (2 * A);
  const variance = n * (2 * q21 + delta * (1 - delta));
  return variance <= 0 ? (x12 - x21 - n * delta === 0 ? 0 : Math.sign(x12 - x21 - n * delta) * Infinity) : (x12 - x21 - n * delta) / Math.sqrt(variance);
}

function bisect(f: (x: number) => number, lo: number, hi: number): number {
  let flo = f(lo);
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (Math.sign(fm) === Math.sign(flo)) { lo = mid; flo = fm; } else hi = mid;
  }
  return (lo + hi) / 2;
}

export function tangoCi(x12: number, x21: number, n: number, z = Z975): Interval {
  const est = (x12 - x21) / n;
  const lower = est <= -1 + 1e-12 ? -1 : bisect((d) => tangoStatistic(x12, x21, n, d) - z, -1 + 1e-12, est);
  const upper = est >= 1 - 1e-12 ? 1 : bisect((d) => tangoStatistic(x12, x21, n, d) + z, est, 1 - 1e-12);
  return { estimate: est, lower, upper };
}

export function tangoNonInferiorityP(x12: number, x21: number, n: number, margin: number): number {
  return phi(tangoStatistic(x12, x21, n, margin));
}

// Past this z, phi(-z) underflows to 0, so a smaller level is not representable.
const Z_MAX = 40;

// One-sided p that Youden J is above 0, by inverting youdenCi: the level phi(-z) at which its lower bound reaches 0.
// When J <= 0 no level below .5 puts the lower bound above 0, so p is 1 minus the level at which the upper bound reaches 0.
export function youdenAboveZeroP(catches: number, wrong: number, falseAlarms: number, correct: number): number {
  if (wrong === 0 || correct === 0) throw new Error(`Youden J needs wrong and correct patches; got ${wrong} wrong and ${correct} correct`);
  const interval = (z: number) => youdenCi(catches, wrong, falseAlarms, correct, z);
  const j = interval(0).estimate;
  if (j === 0) return 0.5;
  if (j > 0) return interval(Z_MAX).lower > 0 ? phi(-Z_MAX) : phi(-bisect((z) => interval(z).lower, 0, Z_MAX));
  return interval(Z_MAX).upper < 0 ? phi(Z_MAX) : phi(bisect((z) => interval(z).upper, 0, Z_MAX));
}

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Linear interpolation between order statistics (Hyndman and Fan type 7, the R default).
export function quantile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (pos - lo);
}

const pickQuantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))];

export function bcaMean(values: number[], resamples: number, seed: number, z = Z975): Interval & { z0: number; acceleration: number } {
  const n = values.length;
  const theta = mean(values);
  const random = mulberry32(seed);
  const boot: number[] = [];
  for (let r = 0; r < resamples; r++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += values[Math.floor(random() * n)];
    boot.push(s / n);
  }
  boot.sort((x, y) => x - y);
  const below = boot.filter((b) => b < theta).length + 0.5 * boot.filter((b) => b === theta).length;
  const z0 = normalQuantile(below / resamples);
  const total = values.reduce((s, x) => s + x, 0);
  const jack = values.map((x) => (total - x) / (n - 1));
  const jm = mean(jack);
  const num = jack.reduce((s, j) => s + (jm - j) ** 3, 0);
  const den = 6 * Math.pow(jack.reduce((s, j) => s + (jm - j) ** 2, 0), 1.5);
  const acceleration = den === 0 ? 0 : num / den;
  const adjusted = (zAlpha: number) => phi(z0 + (z0 + zAlpha) / (1 - acceleration * (z0 + zAlpha)));
  return { estimate: theta, lower: pickQuantile(boot, adjusted(-z)), upper: pickQuantile(boot, adjusted(z)), z0, acceleration };
}

export type Quantiles = { lower: number; upper: number };

// Percentile bootstrap over items; every statistic is computed on the same resamples.
export function percentileBootstrapMany<T, K extends string>(
  items: T[],
  statistics: Record<K, (sample: T[]) => number>,
  resamples: number,
  seed: number,
  quantiles: Quantiles = { lower: 0.025, upper: 0.975 },
): Record<K, Interval> {
  const n = items.length;
  const names = Object.keys(statistics) as K[];
  const random = mulberry32(seed);
  const boot = Object.fromEntries(names.map((name) => [name, [] as number[]])) as Record<K, number[]>;
  for (let r = 0; r < resamples; r++) {
    const sample = Array.from({ length: n }, () => items[Math.floor(random() * n)]);
    for (const name of names) boot[name].push(statistics[name](sample));
  }
  return Object.fromEntries(names.map((name) => {
    const sorted = boot[name].sort((x, y) => x - y);
    return [name, { estimate: statistics[name](items), lower: pickQuantile(sorted, quantiles.lower), upper: pickQuantile(sorted, quantiles.upper) }];
  })) as Record<K, Interval>;
}

export function percentileBootstrap<T>(items: T[], statistic: (sample: T[]) => number, resamples: number, seed: number, quantiles?: Quantiles): Interval {
  return percentileBootstrapMany(items, { value: statistic }, resamples, seed, quantiles).value;
}

export const bootstrapMeanCi = (values: number[], resamples: number, seed: number, quantiles?: Quantiles): Interval =>
  percentileBootstrap(values, mean, resamples, seed, quantiles);

export interface Confusion { tp: number; fn: number; fp: number; tn: number; }
export interface Classified { positive: boolean; flagged: boolean; }

export function confusionOf(cases: Classified[]): Confusion {
  const c = { tp: 0, fn: 0, fp: 0, tn: 0 };
  for (const { positive, flagged } of cases) {
    if (positive) { if (flagged) c.tp++; else c.fn++; }
    else if (flagged) c.fp++; else c.tn++;
  }
  return c;
}

// An empty row or column of the confusion table makes the denominator zero; MCC is then taken as 0 by convention.
export function matthews({ tp, fn, fp, tn }: Confusion): number {
  const den = Math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn));
  return den === 0 ? 0 : (tp * tn - fp * fn) / den;
}

// No flagged and no positive case makes the denominator zero; F1 is then taken as 0 by convention.
export const f1Score = ({ tp, fn, fp }: Confusion): number => (2 * tp + fp + fn === 0 ? 0 : (2 * tp) / (2 * tp + fp + fn));

export function f1AndMccBootstrap(cases: Classified[], resamples: number, seed: number, z = Z975): { f1: Interval; mcc: Interval } {
  return percentileBootstrapMany(
    cases,
    { f1: (sample: Classified[]) => f1Score(confusionOf(sample)), mcc: (sample: Classified[]) => matthews(confusionOf(sample)) },
    resamples,
    seed,
    { lower: phi(-z), upper: phi(z) },
  );
}

// One-sided (alternative: differences below zero) signed-rank test, normal approximation with tie and continuity corrections.
export function wilcoxonSignedRank(diffs: number[]): { n: number; v: number; z: number; p_less: number } {
  const nonzero = diffs.filter((d) => d !== 0);
  const ranked = nonzero.map((d) => ({ d, a: Math.abs(d) })).sort((x, y) => x.a - y.a);
  const ranks = new Array(ranked.length).fill(0);
  let tieTerm = 0;
  for (let i = 0; i < ranked.length; ) {
    let j = i;
    while (j + 1 < ranked.length && ranked[j + 1].a === ranked[i].a) j++;
    const rank = (i + j + 2) / 2;
    for (let k = i; k <= j; k++) ranks[k] = rank;
    const t = j - i + 1;
    tieTerm += t ** 3 - t;
    i = j + 1;
  }
  const n = ranked.length;
  const v = ranked.reduce((s, r, i) => s + (r.d > 0 ? ranks[i] : 0), 0);
  const centre = (n * (n + 1)) / 4;
  const sd = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24 - tieTerm / 48);
  const z = (v - centre + 0.5) / sd;
  return { n, v, z, p_less: phi(z) };
}

export type HolmDecision = { p: number; threshold: number; reject: boolean };

export function holm(pvalues: Record<string, number>, alpha: number): Record<string, HolmDecision> {
  const ordered = Object.entries(pvalues).sort((a, b) => a[1] - b[1]);
  const m = ordered.length;
  const out: Record<string, HolmDecision> = {};
  let stillRejecting = true;
  ordered.forEach(([name, p], i) => {
    const threshold = alpha / (m - i);
    stillRejecting = stillRejecting && p <= threshold;
    out[name] = { p, threshold, reject: stillRejecting };
  });
  return out;
}

export function holmAdjusted(pvalues: number[]): number[] {
  const order = pvalues.map((p, i) => [p, i] as const).sort((x, y) => x[0] - y[0]);
  const m = pvalues.length;
  const out = new Array<number>(m);
  let running = 0;
  order.forEach(([p, i], rank) => {
    running = Math.max(running, Math.min(1, (m - rank) * p));
    out[i] = running;
  });
  return out;
}

export function cohenKappa(pairs: [boolean, boolean][]): { n: number; agree: number; kappa: number } {
  const n = pairs.length;
  const agree = pairs.filter(([x, y]) => x === y).length;
  const p1 = pairs.filter(([x]) => x).length / n;
  const p2 = pairs.filter(([, y]) => y).length / n;
  const pe = p1 * p2 + (1 - p1) * (1 - p2);
  return { n, agree, kappa: pe === 1 ? 1 : (agree / n - pe) / (1 - pe) };
}

// Fleiss kappa for a binary rating: flaggedCounts[i] of `raters` raters flagged subject i.
export function fleissKappa(flaggedCounts: number[], raters: number): number {
  const subjects = flaggedCounts.length;
  const agreement = flaggedCounts.map((k) => (k * k + (raters - k) * (raters - k) - raters) / (raters * (raters - 1)));
  const observed = mean(agreement);
  const pFlagged = flaggedCounts.reduce((s, k) => s + k, 0) / (subjects * raters);
  const expected = pFlagged ** 2 + (1 - pFlagged) ** 2;
  return expected === 1 ? 1 : (observed - expected) / (1 - expected);
}
