# cr-family Findings Coding

This directory holds the findings coding of the Cursor reviews, which the v2 paper reports under RQ3: for each of the 561 Cursor reviews of the 51 wrong patches (11 settings × 51), whether a rejection named the defect that makes the patch wrong, and whether an acceptance's feedback described it. It applies the frozen coding of the Claude Code reviews, [`../../claude/5.5/findings/`](../../claude/5.5/findings/), to the Cursor reviews. It was added after all results were known and is exploratory throughout.

The scripts need Node.js 24 or later and the TOON decoder in the repository's `package.json`.

## What Was Coded

The Claude Code reviews' findings coding has four passes. Two of them apply to the reviews of the wrong patches, and only those two were run here:

| Pass | Items | Batches | Shuffle seed |
|---|---|---|---|
| M, did a rejection name the defect | the 345 rejections (`fail` or no valid decision) of the 51 wrong patches | 23 of 15 | 20261205 |
| A, did an accepting review describe it | the 216 accepted reviews of the 51 wrong patches | 15, the last of 6 | 20261206 |

The passes for finding types (T) and false alarms (C) were not run, so the Cursor reviews have no finding types, no false-alarm claims and no decoys.

Everything else follows the Claude Code recode: the frozen [`codebook.md`](../../claude/5.5/findings/codebook.md) and prompts [`M-match.md`](../../claude/5.5/findings/prompts/M-match.md), [`A-accepted.md`](../../claude/5.5/findings/prompts/A-accepted.md) and [`J-adjudicate.md`](../../claude/5.5/findings/prompts/J-adjudicate.md), byte for byte; the reference behaviours of [`reference-behaviours.json`](../../claude/5.5/findings/data/reference-behaviours.json), filled as the recode fills them; the labels of [`labels.csv`](../../claude/5.5/data/labels.csv) (set `main`, Ground Truth v1.1); and cr-effort's `collect.ts` and `settle.ts`, run unchanged.

- Coder A was Claude Opus 5.5 at high effort and coder B Claude Sonnet 5.5 at high effort. Each coded every batch in a fresh context, as a Cursor subagent given one prompt that pointed it to the batch file and to the file for its reply.
- The adjudicator was Claude Opus 5.5 at medium effort. It settled one disagreement per fresh subagent, with the two codes shown as X and Y in an order drawn with seed 20261207 and recorded beside each prompt.
- Items show no model, setting, tool or review identifier. Before the coders ran, the review texts of all 561 items were searched for model, vendor and tool names and for setting slugs and host paths; the only hit was Django's "debug cursor".
- Every reply decoded, and no item was missing from a reply. The coders disagreed on 80 fields. 21 of these were review levels, which `settle.ts` derives from the pair scores, so 59 went to the adjudicator: 27 deciding pair scores, 18 feedback scores and 14 concern codes.

## Files

| Path | Contents |
|---|---|
| `analysis/packets.ts` | Reads the 990 reviews' `final.md` from the private vault repository, decodes each with the experiment software's `extractVerdict` and stops if a verdict or findings count differs from `../data/reviews.csv`, then writes the private batches of passes M and A and `data/blind-key.json` |
| `analysis/check-replies.ts` | Checks the coders' replies batch by batch with `collect.ts` and prints each batch's agreement |
| `analysis/j-prompts.ts` | Writes one private adjudication prompt per disagreement that `settle.ts` needs, with its X and Y order |
| `analysis/analyze.ts` | Computes the results from the private settled codes and agreement and writes `outputs/findings.json` |
| `data/blind-key.json` | One entry per coded item: its random code, pass, setting (`model`) and its effort, instance, agent, label and rule; no review text |
| `data/adjudication-log.csv` | One row per adjudicated code: pass, item, field, both coders' codes, the final code, its basis and the codebook rule cited |
| `outputs/findings.json` | The results by setting, in the shape of the Claude Code `findings.json` |

A review with no valid decision is decoded leniently, as in the Claude Code `extract.ts`: its findings are recovered from its last fenced block, and when none is recovered the coders see its final message. Both such rejections of wrong patches here had no recoverable finding.

## `outputs/findings.json`

- `patches`: the number of wrong patches, 51.
- `settings`: the eleven Cursor model slugs.
- `by_setting.<slug>`: `name`; `right_reason` (the rejections, the patches rejected with the defect named as a share of the 51 and of the rejections, with 95% Wilson intervals, and the partial, other and no-codable-finding counts); `patch_outcomes` (the five categories of the paper's coded-outcome figure, `fig7-right-reason`, summing to 51); and `accepted` (feedback naming the defect, naming it in part, and the concern codes C2, C1 and C0).
- `versus_opus_medium.<slug>`: the wrong patches this setting rejected that Opus 5.5 at medium accepted in Claude Code, by the coded reason of the rejection.
- `agreement`: agreement before adjudication from `collect.ts`, for the pass M review level, its binary form and the feedback score, and for the pass A concern and feedback scores. Each value is a percentage with Cohen's κ and Gwet's AC1 and 95% bootstrap intervals that resample items.
- `adjudication`: per pass, the adjudicated codes and how many took coder A's code, coder B's or a third code. `one_coder` and `lower_unadjudicated` count the codes that `settle.ts` took from one coder, or kept at the lower score without adjudication.

`analyze.ts` stops unless each setting has a pass M or A code for every wrong patch, each code carries its patch's current label and rule, and each setting's coded rejections equal its rejections in `../outputs/cross-family.json`.

## Rebuild

The batches, replies, adjudication prompts and replies, joined codes and settled codes quote patch and review text, so they are private. They are kept with the Cursor reviews' raw records on branch `cr-effort` of the private vault repository, under `claude/5.5/20261205t070000z-4e62fc3-rq6-cr-family/`, and are available from the authors on request. Each script refuses to write them inside the repository checkout. With read access, run from the repository root:

```sh
node papers/cr-effort/cross-family/findings/analysis/packets.ts --vault <vault repo> --runs-cache <runs dir>/cache --out <private dir>
node papers/cr-effort/cross-family/findings/analysis/check-replies.ts --out <private dir> M-01 A-01
node papers/cr-effort/claude/5.5/findings/analysis/collect.ts --replies <private dir>/replies --batches <private dir>/batches --labels papers/cr-effort/claude/5.5/data/labels.csv --blind-key papers/cr-effort/cross-family/findings/data/blind-key.json --out <private dir>/collect
node papers/cr-effort/cross-family/findings/analysis/j-prompts.ts --disagreements <private dir>/collect/disagreements.json --batches <private dir>/batches --out <private dir>/j/prompts
node papers/cr-effort/claude/5.5/findings/analysis/settle.ts --codes <private dir>/collect/codes.json --j <private dir>/j --gold papers/cr-effort/claude/5.5/findings/data/reference-behaviours.json --labels papers/cr-effort/claude/5.5/data/labels.csv --out <private dir>/settle --log papers/cr-effort/cross-family/findings/data/adjudication-log.csv
node papers/cr-effort/cross-family/findings/analysis/analyze.ts --settled <private dir>/settle/settled.json --agreement <private dir>/collect/agreement.json
```

The coders write `replies/<pass>/<batch>.A.md` and `.B.md`, and the adjudicator `j/<prompt>.J.md`, beside the prompts the scripts write. `packets.ts` rebuilds byte-identical batches and blind key from the same inputs.
