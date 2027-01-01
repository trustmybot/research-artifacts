import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { parseCsv, type Row } from "../../../../harness/analysis/data.ts";

const LABEL_SET = "main";

type Count = { k: number; n: number };
const shortModel = (model: string) => model.replace(/^claude-/, "").replace(/-5-5$/, "");
const sameCount = (a: Count, b: Count) => a.k === b.k && a.n === b.n;
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const readCsv = (path: string) => parseCsv(readFileSync(path, "utf8"), path);

function mainLabels(path: string) {
  const labels = new Map(readCsv(path).filter((r) => r.set === LABEL_SET).map((r) => [r.patch_sha256, r.label]));
  const count = (label: string) => [...labels.values()].filter((l) => l === label).length;
  return { labels, wrong: count("wrong"), correct: count("correct") };
}

function groupCells(rows: Row[]) {
  const cells = new Map<string, Row[]>();
  for (const r of rows) {
    const key = `${r.rung}|${shortModel(r.model)}|${r.effort}`;
    cells.set(key, [...(cells.get(key) ?? []), r]);
  }
  return cells;
}

// Corrected labels, and any verdict other than pass rejects the patch, as cr-effort's models.ts scores it.
function rates(rows: Row[], labels: Map<string, string>) {
  const miss: Count = { k: 0, n: 0 };
  const falseAlarm: Count = { k: 0, n: 0 };
  for (const r of rows) {
    const label = labels.get(r.patch_sha256);
    if (!label) throw new Error(`${r.run}: patch ${r.patch_sha256} has no ${LABEL_SET} label`);
    const accepted = r.verdict === "pass";
    if (label === "wrong") { miss.n++; if (accepted) miss.k++; }
    else { falseAlarm.n++; if (!accepted) falseAlarm.k++; }
  }
  return { miss, false_alarm: falseAlarm };
}

// models.json was scored on the labels it was generated from, which can lag cr-context's labels,
// so the published counts are checked against the baseline scored on those labels.
export function audit(dataDir: string, models: any, publishedLabelsPath: string) {
  const read = (file: string) => readCsv(join(dataDir, file));
  const own = mainLabels(join(dataDir, "labels.csv"));
  const published = mainLabels(publishedLabelsPath);
  const labelPatches = [...own.labels.keys()].sort();

  const baselineCells = [...groupCells(read("baseline.csv"))].map(([key, rows]) => {
    const [rung, model, effort] = key.split("|");
    const mine = rates(rows, own.labels);
    const asPublished = rates(rows, published.labels);
    const reported = models.by_model?.[model]?.rates?.[effort];
    const theirs = reported
      ? { miss: { k: reported.miss_rate.k, n: reported.miss_rate.n }, false_alarm: { k: reported.false_alarm_rate.k, n: reported.false_alarm_rate.n } }
      : null;
    const match = theirs !== null
      && mine.miss.n === own.wrong && mine.false_alarm.n === own.correct
      && asPublished.miss.n === published.wrong && asPublished.false_alarm.n === published.correct
      && sameCount(asPublished.miss, theirs.miss) && sameCount(asPublished.false_alarm, theirs.false_alarm);
    return { rung, model, effort, ...mine, on_published_labels: asPublished, published: theirs, match };
  });

  const allCells = groupCells([...read("results.csv"), ...read("baseline.csv")]);
  const patchCells = [...allCells].map(([key, rows]) => {
    const [rung, model, effort] = key.split("|");
    const patches = rows.map((r) => r.patch_sha256).sort();
    const distinct = [...new Set(patches)];
    return { rung, model, effort, reviews: rows.length, distinct_patches: distinct.length, equals_labels: sameList(patches, labelPatches) };
  });

  const patchMatch = labelPatches.length === own.wrong + own.correct && patchCells.every((c) => c.equals_labels);
  return {
    label_set: LABEL_SET,
    malformed_rule: "reject",
    labels: { wrong: own.wrong, correct: own.correct },
    published_labels: { wrong: published.wrong, correct: published.correct },
    baseline_cells: baselineCells,
    patch_sets: { label_patches: labelPatches.length, cells: patchCells, match: patchMatch },
    match: baselineCells.every((c) => c.match) && patchMatch,
  };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { data: { type: "string" }, models: { type: "string" }, "published-labels": { type: "string" }, out: { type: "string" } } });
  if (!values.data || !values.models || !values["published-labels"] || !values.out) {
    console.error("usage: node audit-baseline.ts --data <data dir> --models <cr-effort models.json> --published-labels <labels.csv models.json was scored on> --out <baseline-audit.json>");
    process.exit(2);
  }
  const report = audit(values.data, JSON.parse(readFileSync(values.models, "utf8")), values["published-labels"]);
  mkdirSync(dirname(values.out), { recursive: true });
  writeFileSync(values.out, JSON.stringify(report, null, 2) + "\n");
  if (!report.match) {
    console.error(`baseline audit failed: see ${values.out}`);
    process.exit(1);
  }
}
