import { join } from "node:path";

import { patchId, readCsv } from "../analysis/data.ts";
import { REPO_ROOT } from "../sources.ts";

const CR_EFFORT_RESULTS = join(REPO_ROOT, "papers", "cr-effort", "claude", "5.5", "data", "results.csv");

// One line per probe review: its verdict beside cr-effort's main-run verdict for the same patch at the same effort.
export function compareVerdicts(probeResults: string, reference: string = CR_EFFORT_RESULTS): { lines: string[]; differing: number } {
  const main = readCsv(reference).rows.filter((row) => row.study_part === "main");
  const verdictOf = new Map(main.map((row) => [`${patchId(row)}|${row.effort}`, row.verdict]));
  let differing = 0;
  const lines = readCsv(probeResults).rows.map((row) => {
    const published = verdictOf.get(`${patchId(row)}|${row.effort}`);
    if (published === undefined) throw new Error(`${row.instance_id} ${row.agent_id} at ${row.effort} is not in ${reference}`);
    const same = published === row.verdict;
    if (!same) differing++;
    return `${row.instance_id} ${row.agent_id} ${row.effort}: probe ${row.verdict}, cr-effort ${published}${same ? "" : " DIFFERS"}`;
  });
  return { lines, differing };
}

if (import.meta.main) {
  const [probeResults] = process.argv.slice(2);
  if (probeResults === undefined) {
    console.error("usage: node harness/probes/compare-verdicts.ts <probe results.csv>");
    process.exitCode = 2;
  } else {
    const { lines, differing } = compareVerdicts(probeResults);
    console.log([...lines, `${differing} of ${lines.length} verdicts differ from cr-effort`].join("\n"));
  }
}
