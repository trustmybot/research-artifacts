import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

import { FINDINGS } from "../../papers/cr-effort/claude/5.5/findings/analysis/packet-lib.ts";
import { buildReference, goldLines, MISMATCHED_SHEETS, parseGroundTruth } from "../../papers/cr-effort/claude/5.5/findings/analysis/reference.ts";

const REFERENCE = join(FINDINGS, "analysis", "reference.ts");
const HEADER = "| Sheet | Instance | Agent | Label | Rule | Overlay | Regression | Opus 5.5 low / medium / high | Failing SWE-ABS tests | Finding | Inefficiency |";
const row = (sheet: string, instance: string, finding: string) => `| ${sheet} | \`${instance}\` | \`agent\` | wrong | Step 1 | | | | | ${finding} | |`;
const table = (...rows: string[]) => ["# Ground truth", "", "## All 90 patches", "", HEADER, "|---|---|---|---|---|---|---|---|---|---|---|", ...rows, "", "## Next"].join("\n");
const labels = (...wrong: string[]) => wrong.map((instance_id) => ({ set: "main", instance_id, agent_id: "agent", label: "wrong", rule: "Step 1" }));
const gold = (statement: string) => ({ behaviours: [{ id: "G1", statement, code_region: "x.py:1" }, { id: "G2", statement: "Second", code_region: null }], contested: ["G2"], dropped: [], changed: [] });

describe("GROUND-TRUTH.md table", () => {
  test("reads each row's finding, keeps an escaped pipe and unwraps code cells", () => {
    const rows = parseGroundTruth(table(row("W01", "a__a-1", "Uses `a \\| b` wrongly"), row("W02", "b__b-2", "")));
    assert.deepEqual(rows, [
      { sheet: "W01", instance_id: "a__a-1", agent_id: "agent", finding: "Uses `a \\| b` wrongly" },
      { sheet: "W02", instance_id: "b__b-2", agent_id: "agent", finding: "" },
    ]);
  });

  test("refuses a missing heading, a changed header or a short row", () => {
    assert.throws(() => parseGroundTruth("# none\n"), /no "## All 90 patches" heading/);
    assert.throws(() => parseGroundTruth(table().replace("| Finding |", "| Note |")), /table header is not/);
    assert.throws(() => parseGroundTruth(table("| W01 | `a` |")), /2 cells, the header has 11/);
  });
});

describe("reference behaviours", () => {
  const gt = parseGroundTruth(table(row("W01", "a__a-1", "Finding one"), row("W02", "b__b-2", "Finding two"), row("W03", "c__c-3", "Finding three")));

  test("keeps the gold of a wrong patch, takes the finding of a mismatched sheet or a patch with no gold, and skips correct patches", () => {
    const { errors, reference, counts } = buildReference(
      [...labels("a__a-1", "b__b-2", "c__c-3"), { set: "main", instance_id: "d__d-4", agent_id: "agent", label: "correct", rule: "Step 7" }],
      { "a__a-1.agent": gold("Gold one"), "b__b-2.agent": gold("Gold two"), "d__d-4.agent": gold("Gold four") },
      gt, ["W02"],
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(Object.keys(reference), ["a__a-1.agent", "b__b-2.agent", "c__c-3.agent"]);
    assert.equal(reference["a__a-1.agent"].source, "gold");
    assert.equal(reference["a__a-1.agent"].behaviours[0].statement, "Gold one");
    for (const [k, f] of [["b__b-2.agent", "Finding two"], ["c__c-3.agent", "Finding three"]]) {
      assert.deepEqual(reference[k], { source: "ground-truth", behaviours: [{ id: "G1", statement: f, code_region: null }], contested: [], dropped: [], changed: [] });
    }
    assert.deepEqual(counts, { wrong: 3, gold: 1, ground_truth: 2 });
  });

  test("reports a mismatched sheet that is missing or not wrong, and a wrong patch with no row or an empty finding", () => {
    const empty = parseGroundTruth(table(row("W01", "a__a-1", ""), row("W02", "b__b-2", "x")));
    const { errors } = buildReference([...labels("a__a-1", "e__e-5"), { set: "main", instance_id: "b__b-2", agent_id: "agent", label: "correct", rule: "Step 7" }], {}, empty, ["W02", "W99"]);
    assert.deepEqual(errors.sort(), [
      "mismatched patch b__b-2.agent is not wrong in the labels",
      "mismatched sheet W99 is not in GROUND-TRUTH.md",
      "wrong patch a__a-1.agent (W01) has an empty Finding cell",
      "wrong patch e__e-5.agent has no GROUND-TRUTH.md row",
    ]);
  });

  test("gold lines name the code region only when there is one", () => {
    assert.equal(goldLines(gold("Gold one")), "G1: Gold one (code region: x.py:1)\nG2: Second");
  });

  test("the committed file is current, with 51 wrong patches of which the 14 mismatched sheets come from GROUND-TRUTH.md", () => {
    const res = spawnSync(process.execPath, [REFERENCE, "--check"], { encoding: "utf8", timeout: 60_000 });
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /51 wrong patches, 31 gold, 20 ground-truth/);
    const committed = JSON.parse(readFileSync(join(FINDINGS, "data", "reference-behaviours.json"), "utf8")) as Record<string, { source: string }>;
    assert.equal(Object.keys(committed).length, 51);
    assert.equal(MISMATCHED_SHEETS.length, 14);
  });
});
