import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

import { parseCsv, type Row } from "../analysis/data.ts";
import { REPO_ROOT } from "../sources.ts";

const GROUND_TRUTH = "GROUND-TRUTH.md";
const LABELS_DOC = "LABELS.md";
const LABELS_CSV = "labels.csv";
const README = "README.md";
const TABLE_HEADING = "## All 90 patches";
const TABLE_COLUMNS = [
  "Sheet",
  "Instance",
  "Agent",
  "Label",
  "Rule",
  "Overlay",
  "Regression",
  "Opus 5.5 low / medium / high",
  "Failing SWE-ABS tests",
  "Finding",
  "Inefficiency",
];
const MAIN_PATCHES = 90;

type TableRow = { sheet: string; line: number; cells: Record<string, string> };
type LabelRow = { line: number; row: Row };
type Doc = { file: string; text: string };

const unescapedPipe = /(?<!\\)\|/;
const codeSpan = /^`([^`]+)`$/;
const labelCell = /^(\*\*)?(wrong|correct)\1(?: \(was (wrong|correct)\))?$/;
const testName = /^test_\w+$/;
const countPhrase = /(\d+) wrong and (\d+) correct/g;

const unwrapCode = (cell: string) => cell.match(codeSpan)?.[1] ?? cell;
const patchKey = (instanceId: string, agentId: string) => `${instanceId} ${agentId}`;

function splitRow(line: string): string[] {
  const parts = line.trim().split(unescapedPipe);
  return parts.slice(1, -1).map((cell) => cell.trim());
}

function parseAllPatchesTable(markdown: string, file: string): TableRow[] {
  const lines = markdown.split("\n");
  const heading = lines.findIndex((line) => line.trim() === TABLE_HEADING);
  if (heading < 0) throw new Error(`${file}: no "${TABLE_HEADING}" heading`);
  const headerIndex = lines.findIndex((line, i) => i > heading && line.startsWith("|"));
  const header = splitRow(lines[headerIndex] ?? "");
  assert.deepEqual(header, TABLE_COLUMNS, `${file}:${headerIndex + 1}: the table header`);
  const rows: TableRow[] = [];
  for (let i = headerIndex + 2; i < lines.length && lines[i].startsWith("|"); i++) {
    const values = splitRow(lines[i]);
    const sheet = values[0] ?? "";
    if (values.length !== TABLE_COLUMNS.length) {
      throw new Error(`${file}:${i + 1}: sheet ${sheet} has ${values.length} cells, the header has ${TABLE_COLUMNS.length}`);
    }
    rows.push({ sheet, line: i + 1, cells: Object.fromEntries(TABLE_COLUMNS.map((column, j) => [column, values[j]])) });
  }
  return rows;
}

function mainLabelRows(csv: string, file: string): LabelRow[] {
  // No field in labels.csv holds a line break, so row i sits on line i + 2.
  return parseCsv(csv, file)
    .map((row, i) => ({ line: i + 2, row }))
    .filter(({ row }) => row.set === "main");
}

const where = (row: TableRow) => `${GROUND_TRUTH}:${row.line} sheet ${row.sheet}`;

function tableMatchesLabels(table: TableRow[], labels: LabelRow[]): string[] {
  const problems: string[] = [];
  if (table.length !== MAIN_PATCHES) problems.push(`${GROUND_TRUTH}: the table has ${table.length} rows, not ${MAIN_PATCHES}`);
  const byKey = new Map(labels.map((entry) => [patchKey(entry.row.instance_id, entry.row.agent_id), entry]));
  const seenSheets = new Set<string>();
  const seenKeys = new Set<string>();
  for (const row of table) {
    if (!/^[WP]\d{2}$/.test(row.sheet)) problems.push(`${where(row)}: the sheet is not W<nn> or P<nn>`);
    if (seenSheets.has(row.sheet)) problems.push(`${where(row)}: the sheet appears twice`);
    seenSheets.add(row.sheet);
    const key = patchKey(unwrapCode(row.cells.Instance), unwrapCode(row.cells.Agent));
    if (seenKeys.has(key)) problems.push(`${where(row)}: ${key} appears twice`);
    seenKeys.add(key);
    if (!byKey.has(key)) problems.push(`${where(row)}: ${key} is not a main row of ${LABELS_CSV}`);
  }
  for (const [key, entry] of byKey) {
    if (!seenKeys.has(key)) problems.push(`${LABELS_CSV}:${entry.line}: ${key} has no row in the ${GROUND_TRUTH} table`);
  }
  return problems;
}

function cellsMatchLabels(table: TableRow[], labels: LabelRow[]): string[] {
  const byKey = new Map(labels.map((entry) => [patchKey(entry.row.instance_id, entry.row.agent_id), entry]));
  const problems: string[] = [];
  for (const row of table) {
    const entry = byKey.get(patchKey(unwrapCode(row.cells.Instance), unwrapCode(row.cells.Agent)));
    if (!entry) continue;
    const csv = entry.row;
    const source = `${LABELS_CSV}:${entry.line}`;
    const label = row.cells.Label.match(labelCell);
    if (!label) {
      problems.push(`${where(row)}: the Label cell "${row.cells.Label}" is not wrong, correct or a bold label with a (was ...) note`);
    } else {
      const [, , now, was] = label;
      if (now !== csv.label) problems.push(`${where(row)}: Label is ${now}, ${source} has label ${csv.label}`);
      const changed = csv.original_label !== csv.label;
      if (changed && was !== csv.original_label) {
        problems.push(`${where(row)}: the Label cell needs "(was ${csv.original_label})", ${source} has original_label ${csv.original_label}`);
      }
      if (!changed && was !== undefined) {
        problems.push(`${where(row)}: the Label cell says "(was ${was})", ${source} has original_label ${csv.original_label}, equal to label`);
      }
    }
    for (const [column, field] of [["Rule", "rule"], ["Overlay", "overlay"], ["Regression", "regression"]]) {
      if (row.cells[column] !== csv[field]) problems.push(`${where(row)}: ${column} is "${row.cells[column]}", ${source} has ${field} "${csv[field]}"`);
    }
  }
  return problems;
}

function failingTestCellsWellFormed(table: TableRow[]): string[] {
  const problems: string[] = [];
  for (const row of table) {
    const cell = row.cells["Failing SWE-ABS tests"];
    if (cell === "none") continue;
    for (const part of cell.split("<br>")) {
      const name = part.match(codeSpan)?.[1];
      if (name === undefined || !testName.test(name)) problems.push(`${where(row)}: "${part}" in Failing SWE-ABS tests is not a backticked test_ name`);
    }
  }
  return problems;
}

function regressionMarksFollowRules(labels: LabelRow[]): string[] {
  const problems: string[] = [];
  for (const { line, row } of labels) {
    const expected = row.rule === "Step 2" ? "yes" : row.overlay.split(" ").includes("O6") ? "no" : "";
    if (row.regression !== expected) {
      problems.push(
        `${LABELS_CSV}:${line} ${patchKey(row.instance_id, row.agent_id)}: regression is "${row.regression}", rule ${row.rule} and overlay "${row.overlay}" need "${expected}"`,
      );
    }
  }
  return problems;
}

function countLabels(labels: LabelRow[], column: "label" | "original_label"): string {
  const wrong = labels.filter(({ row }) => row[column] === "wrong").length;
  return `${wrong} wrong and ${labels.length - wrong} correct`;
}

function countPhrasesMatchLabels(docs: Doc[], labels: LabelRow[], mustStateLabelCounts: string[]): string[] {
  const current = countLabels(labels, "label");
  const original = countLabels(labels, "original_label");
  const problems: string[] = [];
  for (const { file, text } of docs) {
    let statesCurrent = false;
    text.split("\n").forEach((line, i) => {
      for (const [phrase] of line.matchAll(countPhrase)) {
        if (phrase === current) statesCurrent = true;
        else if (phrase !== original) problems.push(`${file}:${i + 1}: "${phrase}" is neither label's "${current}" nor original_label's "${original}"`);
      }
    });
    if (mustStateLabelCounts.includes(file) && !statesCurrent) problems.push(`${file}: never states label's "${current}"`);
  }
  return problems;
}

const readRepoFile = (file: string) => readFileSync(join(REPO_ROOT, file), "utf8");

describe("GROUND-TRUTH.md agrees with labels.csv", () => {
  const table = parseAllPatchesTable(readRepoFile(GROUND_TRUTH), GROUND_TRUTH);
  const labels = mainLabelRows(readRepoFile(LABELS_CSV), LABELS_CSV);
  const docs: Doc[] = [GROUND_TRUTH, LABELS_DOC, README]
    .filter((file) => existsSync(join(REPO_ROOT, file)))
    .map((file) => ({ file, text: readRepoFile(file) }));

  test("SC1: the All-90 table has 90 unique sheets whose patches are exactly the main rows", () => {
    assert.equal(labels.length, MAIN_PATCHES);
    assert.deepEqual(tableMatchesLabels(table, labels), []);
  });

  test("SC2: Label, the (was ...) note, Rule, Overlay and Regression match labels.csv", () => {
    assert.deepEqual(cellsMatchLabels(table, labels), []);
  });

  test("SC3: every Failing SWE-ABS tests cell is none or backticked test_ names joined by <br>", () => {
    assert.deepEqual(failingTestCellsWellFormed(table), []);
  });

  test("SC4: regression is yes on Step 2, no on O6 and empty elsewhere", () => {
    assert.deepEqual(regressionMarksFollowRules(labels), []);
  });

  test("SC5: every count phrase states the label or original_label counts", () => {
    assert.deepEqual(countPhrasesMatchLabels(docs, labels, [GROUND_TRUTH, LABELS_DOC]), []);
  });
});

describe("SC6: a planted fault names where it is", () => {
  const CSV_HEADER = "set,instance_id,agent_id,patch_sha256,original_label,rule,label,overlay,regression";
  const tableText = (rows: string[]) =>
    [TABLE_HEADING, `| ${TABLE_COLUMNS.join(" | ")} |`, `|${"---|".repeat(TABLE_COLUMNS.length)}`, ...rows].join("\n");
  const tableRow = (sheet: string, instance: string, label: string, rule: string, regression: string, tests: string) =>
    `| ${sheet} | \`${instance}\` | \`agent\` | ${label} | ${rule} | | ${regression} | pass / pass / pass | ${tests} | finding | |`;
  const csv = (rows: string[]) => [CSV_HEADER, ...rows].join("\n");
  const goodCsv = csv(["main,django-1,agent,sha1,wrong,Step 2,wrong,,yes", "main,django-2,agent,sha2,wrong,Step 5,correct,,"]);
  const goodRows = [
    tableRow("W01", "django-1", "wrong", "Step 2", "yes", "`test_one`<br>`test_two`"),
    tableRow("W02", "django-2", "**correct** (was wrong)", "Step 5", "", "none"),
  ];

  test("a row without 11 cells names its sheet", () => {
    const short = "| W03 | `django-3` | `agent` | wrong |";
    assert.throws(() => parseAllPatchesTable(tableText([...goodRows, short]), GROUND_TRUTH), /sheet W03 has 4 cells/);
  });

  test("SC1: a patch missing from labels.csv names its sheet", () => {
    const table = parseAllPatchesTable(tableText([...goodRows, tableRow("P01", "django-9", "wrong", "Step 3", "", "none")]), GROUND_TRUTH);
    const problems = tableMatchesLabels(table, mainLabelRows(goodCsv, LABELS_CSV));
    assert.ok(problems.some((p) => p.includes("sheet P01") && p.includes("django-9")), problems.join("\n"));
  });

  test("SC2: a label mismatch names its sheet", () => {
    const rows = [goodRows[0], tableRow("W02", "django-2", "wrong", "Step 5", "", "none")];
    const problems = cellsMatchLabels(parseAllPatchesTable(tableText(rows), GROUND_TRUTH), mainLabelRows(goodCsv, LABELS_CSV));
    assert.ok(problems.some((p) => p.includes("sheet W02") && p.includes("Label is wrong")), problems.join("\n"));
    assert.ok(problems.some((p) => p.includes("sheet W02") && p.includes("(was wrong)")), problems.join("\n"));
  });

  test("SC3: a docstring line as a test name names its sheet", () => {
    const rows = [goodRows[0], tableRow("W02", "django-2", "**correct** (was wrong)", "Step 5", "", "`test_ok`<br>`Checks that the alias is kept.`")];
    const problems = failingTestCellsWellFormed(parseAllPatchesTable(tableText(rows), GROUND_TRUTH));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /sheet W02.*Checks that the alias is kept/);
  });

  test("SC4: a regression mark on a Step 3 row names its file and line", () => {
    const labels = mainLabelRows(csv(["main,django-1,agent,sha1,wrong,Step 2,wrong,,yes", "main,django-3,agent,sha3,correct,Step 3,wrong,,yes"]), LABELS_CSV);
    assert.deepEqual(regressionMarksFollowRules(labels), [
      `${LABELS_CSV}:3 django-3 agent: regression is "yes", rule Step 3 and overlay "" need ""`,
    ]);
  });

  test("SC5: a stale count phrase names its file and line", () => {
    const labels = mainLabelRows(goodCsv, LABELS_CSV);
    const docs = [
      { file: GROUND_TRUTH, text: "intro\nfrom 2 wrong and 0 correct to 1 wrong and 1 correct" },
      { file: LABELS_DOC, text: "1 wrong and 1 correct\nnow 3 wrong and 1 correct" },
      { file: README, text: "no counts here" },
    ];
    assert.deepEqual(countPhrasesMatchLabels(docs, labels, [GROUND_TRUTH, LABELS_DOC]), [
      `${LABELS_DOC}:2: "3 wrong and 1 correct" is neither label's "1 wrong and 1 correct" nor original_label's "2 wrong and 0 correct"`,
    ]);
  });
});
