// The input files: the released ones under papers/cr-effort/ when this folder sits at papers/cr-effort/cross-family/latex/,
// otherwise the frozen copies in data/, which are byte-identical to them.
import { existsSync } from "node:fs";
import { join } from "node:path";

const PAPER = join(import.meta.dirname, "..", "..", "..");
const FROZEN = join(import.meta.dirname, "data");
const pick = (released: string, frozen: string) => {
  const path = join(PAPER, released);
  return existsSync(path) ? path : join(FROZEN, frozen);
};

export const INPUTS = {
  models: pick("claude/5.5/outputs/models.json", "models.json"),
  shallowPass: pick("claude/5.5/outputs/shallow-pass.json", "shallow-pass.json"),
  labels: pick("claude/5.5/data/labels.csv", "labels.csv"),
  mainReviews: pick("claude/5.5/haiku-vs-opus/data/reviews.csv", "main-reviews.csv"),
  crossFamily: pick("cross-family/outputs/cross-family.json", "cross-family.json"),
  crossFamilyReviews: pick("cross-family/data/reviews.csv", "cross-family-reviews.csv"),
  mainFindings: pick("claude/5.5/findings/outputs/findings.json", "main-findings.json"),
  crossFamilyFindings: pick("cross-family/findings/outputs/findings.json", "cross-family-findings.json"),
};
