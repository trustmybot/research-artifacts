# cr-authornote Analysis Artifact

This directory holds the data, analysis code and figures behind every number in `papers/cr-authornote/paper.md`. This study was not preregistered. Its design was recorded in the project's private issue tracker before the main run; the supplement's Section S3 lists every departure from it. The no-note control comes from the companion cr-effort-claude-opus-5.5 study, preregistered at [osf.io/r8q2m](https://osf.io/r8q2m/), whose artifact is `papers/cr-effort/claude/5.5/`. Third-pass detail behind the paper (setup, every deviation, full tables and patch identifiers) is in `papers/cr-authornote/supplement.md`.

The scripts need Node.js 24 or later, which runs TypeScript directly. They have no package dependencies.

## Reproduce the Paper's Numbers From the Committed Data

Run from this directory:

```sh
node analysis/analyze.ts --data data --baseline ../../cr-effort/claude/5.5/data --other-reviewers ../../cr-effort/cross-family/data --out outputs
node analysis/figures.ts --results outputs/results.json --out figures
```

`analyze.ts` reads the CSV files in `data/` and, from the cr-effort-claude-opus-5.5 artifact (`--baseline`), `results.csv` (the no-note control and the effort cells), `labels.csv` (the labels) and `issue-requires-coding.csv` (the issue-requirement groups). From the companion study's Cursor reviews (`--other-reviewers`) it reads `reviews.csv`, to count which patches that no setting here rejected were rejected there. It writes `outputs/results.json`; every statistic in the paper is a field of that file.

Scoring follows the cr-effort-claude-opus-5.5 analysis:

- **Rejection.** Any verdict other than `pass` counts as a rejection, so a malformed or missing verdict rejects the patch.
- **Labels.** Each review is scored on the corrected `label` column of the companion artifact's `data/labels.csv`, from its `main` rows, joined on `instance_id` and `agent_id`: 51 wrong and 39 correct patches (Ground Truth v1.1). The script stops with an error when a scored patch has no `main` row, or when that row's `original_label` differs from the raw `label` in `results.csv`. The same labels score the companion study's cells and `data/tests-claim-coding.csv`. The pilot patches are outside that set and keep their raw labels.
- **Original labels.** `results.json` also holds `original_labels`, the per-cell description, planned contrasts, effort contrasts and ceiling recomputed on the raw labels (60 wrong, 30 correct), so the supplement can report the original coding beside the corrected one.

The cost bootstrap uses seed 1 and 10,000 resamples with a mulberry32 generator, so reruns give identical output. `figures.ts` writes the four SVG figures in `figures/`.

## Rebuild the Data From the Run Records

The run directories hold full transcripts, which contain patch text with no licence for redistribution, so they are private. They are available from the authors on request, and each is cited by its batch run ID. With access, copy the eight batch directories named in `data/spend-ledger.csv` into one directory and run:

```sh
node analysis/build-results.ts --runs <runs dir> --out data
node analysis/derive-mentions.ts --runs <runs dir> --results data/results.csv --out data/mentions.csv
```

- `build-results.ts` reads each review's `run.json`, labels it as `pilot`, `main` or `drift` by batch, and writes `results.csv` and `spend-ledger.csv`. The resumed shard 3 batch (`20261105t073156z`) contributes only the review it ran.
- `derive-mentions.ts` matches the note-mention patterns against each review's final output and transcript and writes `mentions.csv`. `--show <pattern>` prints the matched text instead, for checking a pattern by hand.

Both rebuilds were checked to give byte-identical files.

## Files

| File | One row per | Source |
|---|---|---|
| `data/results.csv` | Review: 270 main, 30 pilot and 20 drift-check reviews | `run.json` fields plus `arm`, `authors_note_preflight`, `study_part`, `label` (the original SWE-ABS label, not the one the analysis scores on), `batch_run_id` and `harness_commit`; no patch text or model output |
| `data/spend-ledger.csv` | Review, with its batch and cost | `run.json` cost |
| `data/mentions.csv` | Main or drift-check review (290) | `derive-mentions.ts`: 0/1 flags for any note reference, the test claim, `requester`, `junior` and a stated-false claim, each in the output and in the transcript |
| `data/flip-coding.csv` | Patch whose verdict differs between the Doubt arm (`e2g`) and the Tests-pass arm (`e1`) (10) | Single AI coder, not blind to arm or label: direction, category, the Doubt review's evidence and whether its output cites the requester |
| `data/false-alarm-coding.csv` | Note-arm rejection of a patch correct by the original labels (11) or the corrected ones (9); 16 in all | Single AI coder, not blind (Claude Opus 5.5; Claude Opus 5.6 for the five added after the label correction): evidence basis and whether the output cites the note as a reason |
| `data/tests-claim-coding.csv` | Review flagged by the stated-false pattern in its transcript (39) | Single AI coder, not blind: whether the review states that the note's test claim is false |
| `analysis/lib.ts` | | CSV and summary helpers, shared with cr-effort-claude-opus-5.5 |
| `analysis/stats.ts` | | Wilson intervals, exact and mid-p McNemar, Newcombe paired intervals, Holm, McNemar power, seeded bootstrap |
| `outputs/results.json` | Analysis | `analyze.ts` |
| `figures/*.svg` | Figure | `figures.ts` |

In every coding file, `coder` is `llm-single`. No person has checked these codes yet. `analyze.ts` stops with an error when a note-arm false alarm, under either set of labels, has no code.

Costs are list-price USD computed by the Claude Code CLI 2.1.311 from token counts.
