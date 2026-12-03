import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const VAULT_REF = "origin/cr-effort";
const VAULT_BATCHES = "claude/5.5";
const TIMEOUT_MS = 300_000;

const [vault, out] = process.argv.slice(2);
const ids = execFileSync("git", ["-C", vault, "ls-tree", "--name-only", VAULT_REF, `${VAULT_BATCHES}/`], { encoding: "utf8", timeout: TIMEOUT_MS })
  .split("\n")
  .map((path) => path.split("/").pop()!)
  .filter((id) => id.includes("fa7afee-models-sonnet-haiku"));
for (const id of ids) {
  const dest = join(out, id);
  mkdirSync(dest, { recursive: true });
  const tar = execFileSync("git", ["-C", vault, "archive", VAULT_REF, `${VAULT_BATCHES}/${id}`], { maxBuffer: 1 << 30, timeout: TIMEOUT_MS });
  execFileSync("tar", ["-x", "-C", dest, `--strip-components=${VAULT_BATCHES.split("/").length + 1}`], { input: tar, timeout: TIMEOUT_MS });
  console.log(id);
}
