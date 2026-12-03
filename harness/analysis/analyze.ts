import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { REPO_ROOT } from "../sources.ts";
import { readStudy, StudyError } from "../study/manifest.ts";
import { analyzeStudy, type StudyResults } from "./run.ts";

export const RESULTS_FILE = "results.json";
const USAGE = "usage: node harness/analysis/analyze.ts --study <id|path.json> --out <dir>";

export function analyzeStudyFile(idOrPath: string, root: string = REPO_ROOT): StudyResults {
  const { manifest, sha256 } = readStudy(idOrPath, { root });
  if (manifest.analysis === null) throw new StudyError(idOrPath, [`study ${manifest.id} declares no analysis (its analysis is {})`]);
  return analyzeStudy(manifest.analysis, { id: manifest.id, sha256, root });
}

export const resultsJson = (results: StudyResults): string => `${JSON.stringify(results, null, 2)}\n`;

function main(argv: string[]): number {
  let values: { study?: string; out?: string };
  try {
    ({ values } = parseArgs({ args: argv, options: { study: { type: "string" }, out: { type: "string" } }, strict: true }));
  } catch (error) {
    console.error(`${(error as Error).message}\n${USAGE}`);
    return 2;
  }
  if (!values.study || !values.out) {
    console.error(USAGE);
    return 2;
  }
  let results: StudyResults;
  try {
    results = analyzeStudyFile(values.study);
  } catch (error) {
    if (!(error instanceof StudyError)) throw error;
    console.error(error.message);
    return 2;
  }
  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, RESULTS_FILE), resultsJson(results));
  console.log(join(out, RESULTS_FILE));
  return 0;
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
