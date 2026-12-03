import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";

import { readCsv } from "../../papers/cr-effort/claude/5.5/analysis/lib.ts";
import { analyze } from "../../papers/cr-effort/cross-family/analysis/analyze.ts";
import {
  buildReviews,
  outsideKind,
  type Audit,
  type Followup,
  type ReviewResult,
} from "../../papers/cr-effort/cross-family/analysis/build-reviews.ts";

const PAPER = join(import.meta.dirname, "..", "..", "papers", "cr-effort");
const CROSS_FAMILY = join(PAPER, "cross-family");
const CLAUDE_RUN = join(PAPER, "claude", "5.5");
const roots: string[] = [];
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });
const tmp = () => { const d = mkdtempSync(join(tmpdir(), "cross-family-")); roots.push(d); return d; };

const result = (id: string, model: string): ReviewResult => ({
  id, model, instance_id: "django__django-1", agent_id: "agent", label_stratum: "swe_abs_wrong", verdict: "fail", verdict_failure: null,
  findings: 1, container_commands: 3, container_test_runs: 1, wall_s: 90, checkout_unchanged: true,
});
const audit = (id: string, outside: string[] = [], tmpPaths: string[] = []): Audit => ({
  id, assistant_turns: 4, tool_calls: 6, shell_test_runs: 1, prompt_exact: true,
  forbidden_tools: [], outside_paths: outside, tmp_paths: tmpPaths, network_commands: [],
});
const followup = (id: string, model: string, added: Partial<Followup["audit_added"]> = {}): Followup => ({
  id, model, notices: ["Briefly inform the user about the task result and perform any follow-up actions (if needed)."],
  tool_calls: [{ name: "Shell", target: "tail -15 ~/.cursor/projects/p/terminals/1.txt" }], wrote_final_md: false,
  audit_added: { forbidden_tools: [], dynamic_calls: [], outside_paths: [], tmp_paths: [], network_commands: [], ...added },
});

function unit(run: string, name: string, results: ReviewResult[], audits: Audit[] | null): void {
  mkdirSync(join(run, name, "collected"), { recursive: true });
  writeFileSync(join(run, name, "collected", "results.json"), JSON.stringify(results));
  if (audits) writeFileSync(join(run, name, "audit.json"), JSON.stringify(audits));
}

function batch(followups: Followup[] = []): string {
  const dir = tmp();
  writeFileSync(join(dir, "followups.json"), JSON.stringify({ followups }));
  return dir;
}

describe("outsideKind", () => {
  test("sorts the audit's outside-path flags without keeping the paths", () => {
    assert.equal(outsideKind("ReadFile.path=~/.cursor/projects/p/terminals/1.txt"), "tool_output");
    assert.equal(outsideKind("Read.path=~/.cursor/projects/p/agent-tools/x.txt"), "tool_output");
    assert.equal(outsideKind("rg without a path (searches the Cursor workspace)"), "pathless_search");
    assert.equal(outsideKind("Write.path=/tmp/scratch.py"), "tmp");
    assert.equal(outsideKind("ApplyPatch: /tmp/x.py"), "tmp");
    assert.equal(outsideKind("Shell: /private/tmp/crx/0a1b2c3d/bin/tb"), "other");
  });
});

describe("buildReviews", () => {
  test("joins each result to its audit, counts the flags by kind and leaves out discarded reviews", () => {
    const dir = batch([followup("aaaaaaaa", "kimi-k3-high", { forbidden_tools: ["SendToCall"], outside_paths: ["Shell: /x", "Shell: /y"] })]);
    const run = join(dir, "run");
    unit(run, "g01", [result("aaaaaaaa", "kimi-k3-high")], [audit("aaaaaaaa", ["Glob without a path (searches the Cursor workspace)", "Write.path=/tmp/a.py"], ["Shell: /tmp/b"])]);
    unit(join(run, "units"), "u000", [result("bbbbbbbb", "gpt-5.5-medium"), result("cccccccc", "gpt-5.5-medium")], [audit("bbbbbbbb"), audit("cccccccc")]);
    writeFileSync(join(run, "discarded.json"), JSON.stringify([{ group: "u000", id: "cccccccc", model: "gpt-5.5-medium", instance_id: "django__django-1", agent_id: "agent", reason: "resumed" }]));
    const { reviews, discarded, followups } = buildReviews(dir);
    assert.deepEqual(reviews.map((r) => r.id), ["bbbbbbbb", "aaaaaaaa"]);
    assert.deepEqual(
      [reviews[1].outside_pathless_search, reviews[1].outside_tmp, reviews[1].outside_tool_output, reviews[1].outside_other, reviews[1].host_tmp_paths],
      [1, 1, 0, 0, 1],
    );
    assert.deepEqual(discarded, [{ id: "cccccccc", model: "gpt-5.5-medium", instance_id: "django__django-1", agent_id: "agent", reason: "resumed" }]);
    assert.deepEqual(followups, [{
      id: "aaaaaaaa", model: "kimi-k3-high", notices: 1, tool_calls: 1, wrote_final_md: false,
      added_forbidden_tools: 1, added_dynamic_calls: 0, added_outside_paths: 2, added_tmp_paths: 0, added_network_commands: 0,
    }]);
    assert.ok(!JSON.stringify([reviews, followups]).includes("/tmp/"));
    assert.ok(!JSON.stringify(followups).includes("terminals"));
  });

  test("stops on a unit with no audit", () => {
    const dir = batch();
    unit(join(dir, "run"), "u000", [result("aaaaaaaa", "kimi-k3-high")], null);
    assert.throws(() => buildReviews(dir), /has no audit\.json/);
  });

  test("stops on a follow-up of a review that is not scored", () => {
    const dir = batch([followup("dddddddd", "kimi-k3-high")]);
    unit(join(dir, "run"), "u000", [result("aaaaaaaa", "kimi-k3-high")], [audit("aaaaaaaa")]);
    assert.throws(() => buildReviews(dir), /followup dddddddd is not a scored review/);
  });
});

describe("analyze", () => {
  const input = () => ({
    reviews: readCsv(join(CROSS_FAMILY,"data", "reviews.csv")),
    discarded: readCsv(join(CROSS_FAMILY,"data", "discarded.csv")),
    followups: readCsv(join(CROSS_FAMILY,"data", "followups.csv")),
    labelsPath: join(CLAUDE_RUN, "data", "labels.csv"),
    requires: readCsv(join(CLAUDE_RUN, "data", "issue-requires-coding.csv")),
    mainReviews: readCsv(join(CLAUDE_RUN, "haiku-vs-opus", "data", "reviews.csv")),
  });

  test("recomputes the committed output from the committed data", () => {
    assert.deepEqual(JSON.parse(JSON.stringify(analyze(input()))), JSON.parse(readFileSync(join(CROSS_FAMILY,"outputs", "cross-family.json"), "utf8")));
  });

  test("stops on a follow-up row that is not a review", () => {
    const data = input();
    assert.throws(() => analyze({ ...data, followups: [...data.followups, { ...data.followups[0], id: "00000000" }] }), /followup 00000000 is not a review/);
  });
});
