import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, test } from "node:test";

import { REPO_ROOT } from "../sources.ts";

// The OSF filings pin each analyze.ts by sha256, but not the files it imports. These are the imported files' bytes at
// filing time; a filed study's analysis must keep running the code it was filed with.
const FILED_IMPORTS: Record<string, Record<string, string>> = {
  "cr-skill-claude-opus-5.5": {
    "papers/cr-effort/claude/5.5/analysis/lib.ts": "6e5c602f046d43c7491ff4ef0ded517b707a85c9178d894cd8fb4799af4292c0",
    "papers/cr-effort/claude/5.5/analysis/stats.ts": "1bc7239780adf28aefd3d0edda56ec2a452c3c789c98523fd8d61b1fb51657b0",
  },
  "cr-vote-claude-haiku-5.5": {
    "papers/cr-effort/claude/5.5/analysis/lib.ts": "6e5c602f046d43c7491ff4ef0ded517b707a85c9178d894cd8fb4799af4292c0",
    "papers/cr-effort/claude/5.5/analysis/stats.ts": "1bc7239780adf28aefd3d0edda56ec2a452c3c789c98523fd8d61b1fb51657b0",
  },
};

// Static `import ... from`, `export ... from`, bare `import "x"` and dynamic `import("x")` specifiers.
const SPECIFIER = /\b(?:import|export)\b[^;'"]*?\bfrom\s*["']([^"']+)["']|\bimport\s*\(?\s*["']([^"']+)["']/g;

const repoPath = (absolute: string) => relative(REPO_ROOT, absolute).split(sep).join("/");

function relativeImports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(SPECIFIER)].map((m) => m[1] ?? m[2]).filter((s) => s.startsWith("."));
}

function importClosure(entry: string): string[] {
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift()!;
    for (const specifier of relativeImports(file)) {
      const target = resolve(dirname(file), specifier);
      const path = repoPath(target);
      if (path.startsWith("../")) throw new Error(`${repoPath(file)} imports ${specifier}, outside the repo`);
      if (target === entry || seen.has(path)) continue;
      seen.add(path);
      queue.push(target);
    }
  }
  return [...seen].sort();
}

const sha256 = (path: string) => createHash("sha256").update(readFileSync(join(REPO_ROOT, path))).digest("hex");

describe("files imported by filed OSF analyses are pinned", () => {
  for (const [study, pinned] of Object.entries(FILED_IMPORTS)) {
    test(study, () => {
      const imported = importClosure(join(REPO_ROOT, "osf", study, "analyze.ts"));
      assert.deepEqual(imported, Object.keys(pinned).sort(), `the filed study ${study}: osf/${study}/analyze.ts imports a different set of files than this test pins`);
      for (const path of imported) {
        assert.equal(sha256(path), pinned[path], `${path} changed, but the filed study ${study} imports it from osf/${study}/analyze.ts; revert the edit and put new code in harness/analysis/`);
      }
    });
  }
});
