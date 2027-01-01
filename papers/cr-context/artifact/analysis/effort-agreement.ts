import { readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseCsv, type Row } from "../../../../harness/analysis/data.ts";

const ARTIFACT = join(import.meta.dirname, "..");
const REPO_ROOT = join(ARTIFACT, "..", "..", "..");
const DATA = join(ARTIFACT, "data");
const EFFORT_RESULTS = join(REPO_ROOT, "papers", "cr-effort", "claude", "5.5", "data", "results.csv");
const OUT = join(ARTIFACT, "outputs", "effort-agreement.json");
const LABEL_SET = "main";
const MODEL = "claude-opus-5-5";
const REFERENCE_EFFORT = "high";

const readCsv = (path: string) => parseCsv(readFileSync(path, "utf8"), path);
const repoPath = (path: string) => relative(REPO_ROOT, path).split("\\").join("/");
const decision = (r: Row) => (r.verdict === "pass" ? "accept" : "reject");

function byPatch(rows: Row[]): Map<string, Row> {
  const map = new Map<string, Row>();
  for (const r of rows) {
    if (map.has(r.patch_sha256)) throw new Error(`duplicate review of ${r.instance_id} ${r.agent_id}`);
    map.set(r.patch_sha256, r);
  }
  return map;
}

export function agreement() {
  const labels = new Map(readCsv(join(DATA, "labels.csv")).filter((r) => r.set === LABEL_SET).map((r) => [r.patch_sha256, r.label]));
  const issue = new Map(readCsv(join(DATA, "issue-requires-coding.csv")).map((r) => [`${r.instance_id}|${r.agent_id}`, r.issue_requires_failing_test]));
  const opus = (rows: Row[]) => rows.filter((r) => r.model === MODEL);
  const rungs: Record<string, Map<string, Row>> = {
    read_only: byPatch(opus(readCsv(join(DATA, "results.csv"))).filter((r) => r.rung === "read_only")),
    tests: byPatch(opus(readCsv(join(DATA, "results.csv"))).filter((r) => r.rung === "tests")),
    tests_spec: byPatch(opus(readCsv(join(DATA, "baseline.csv")))),
  };
  const reference = byPatch(opus(readCsv(EFFORT_RESULTS)).filter((r) => r.effort === REFERENCE_EFFORT && r.study_part === "main"));

  const cells = Object.entries(rungs).map(([rung, reviews]) => {
    const tally = { wrong: { same: 0, n: 0 }, correct: { same: 0, n: 0 } };
    const differing = [];
    for (const [sha, ref] of reference) {
      const label = labels.get(sha) as "wrong" | "correct" | undefined;
      const review = reviews.get(sha);
      if (!label || !review) throw new Error(`no label or ${rung} review for ${ref.instance_id} ${ref.agent_id}`);
      const same = decision(review) === decision(ref);
      tally[label].n += 1;
      if (same) tally[label].same += 1;
      else differing.push({
        instance_id: ref.instance_id,
        agent_id: ref.agent_id,
        label,
        issue_requires_failing_test: issue.get(`${ref.instance_id}|${ref.agent_id}`) ?? null,
        [rung]: decision(review),
        reference: decision(ref),
      });
    }
    return {
      rung,
      same: tally.wrong.same + tally.correct.same,
      n: tally.wrong.n + tally.correct.n,
      wrong: tally.wrong,
      correct: tally.correct,
      differing,
    };
  });

  return {
    generated_from: {
      labels: repoPath(join(DATA, "labels.csv")),
      context_reviews: [repoPath(join(DATA, "results.csv")), repoPath(join(DATA, "baseline.csv"))],
      reference_reviews: repoPath(EFFORT_RESULTS),
      issue_requirement: repoPath(join(DATA, "issue-requires-coding.csv")),
    },
    exploratory: true,
    model: MODEL,
    reference: `cr-effort ${MODEL} at ${REFERENCE_EFFORT} effort, main run, issue and shell`,
    malformed_as: "reject",
    cells,
  };
}

if (import.meta.main) {
  writeFileSync(OUT, `${JSON.stringify(agreement(), null, 2)}\n`);
  console.log(`wrote ${repoPath(OUT)}`);
}
