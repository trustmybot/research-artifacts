export const Z975 = 1.959963984540054;

export type Interval = { estimate: number; lower: number; upper: number };

export function wilson(k: number, n: number, z = Z975): [number, number] {
  if (n === 0) return [NaN, NaN];
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

function logChoose(n: number, k: number): number {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}

export const binomPmf = (k: number, n: number, p = 0.5): number => {
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  return Math.exp(logChoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p));
};

export function mcnemarTwoSided(b: number, c: number): { exact_p: number; mid_p: number } {
  const n = b + c;
  if (n === 0) return { exact_p: 1, mid_p: 1 };
  const k = Math.min(b, c);
  let tail = 0;
  for (let i = 0; i <= k; i++) tail += binomPmf(i, n);
  const exact = Math.min(1, 2 * tail);
  const mid = b === c ? 1 - binomPmf(k, n) : Math.min(1, 2 * (tail - 0.5 * binomPmf(k, n)));
  return { exact_p: exact, mid_p: mid };
}

export function newcombePaired(a: number, b: number, c: number, d: number, z = Z975): Interval {
  const n = a + b + c + d;
  const p1 = (a + b) / n;
  const p2 = (a + c) / n;
  const [l1, u1] = wilson(a + b, n, z);
  const [l2, u2] = wilson(a + c, n, z);
  const margins = (a + b) * (c + d) * (a + c) * (b + d);
  let numerator = a * d - b * c;
  if (numerator > 0) numerator = Math.max(numerator - n / 2, 0);
  const corr = margins === 0 ? 0 : numerator / Math.sqrt(margins);
  const est = p1 - p2;
  const dl = Math.sqrt(Math.max(0, (p1 - l1) ** 2 - 2 * corr * (p1 - l1) * (u2 - p2) + (u2 - p2) ** 2));
  const du = Math.sqrt(Math.max(0, (u1 - p1) ** 2 - 2 * corr * (u1 - p1) * (p2 - l2) + (p2 - l2) ** 2));
  return { estimate: est, lower: est - dl, upper: est + du };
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

export function bootstrapMeanCi(values: number[], resamples: number, seed: number): Interval {
  const n = values.length;
  const random = mulberry32(seed);
  const boot: number[] = [];
  for (let r = 0; r < resamples; r++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += values[Math.floor(random() * n)];
    boot.push(s / n);
  }
  boot.sort((x, y) => x - y);
  const pick = (q: number) => boot[Math.min(resamples - 1, Math.max(0, Math.floor(q * resamples)))];
  return { estimate: values.reduce((s, x) => s + x, 0) / n, lower: pick(0.025), upper: pick(0.975) };
}
