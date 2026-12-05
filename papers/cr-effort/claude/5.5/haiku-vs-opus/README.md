# cr-effort-claude-haiku-5.5 Analysis Artifact

This directory holds the data and analysis code behind every number in `papers/cr-effort/claude/5.5/haiku-vs-opus/analysis.md`, the exploratory analysis comparing Haiku 5.5 at high effort with Opus 5.5 at medium effort, which share many catches but are not shown to be close.

The scripts need Node.js 24 or later, which runs TypeScript directly. They have no package dependencies.

## Files

| Path | Contents |
|---|---|
| `analysis/analyze.ts` | Agreement, variance decomposition, issue-requirement split, paired work measures and the manual evidence-coding summary; writes one JSON file and prints it |
| `analysis/features.ts` | Builds `data/reviews.csv` from the Opus 5.5 run directories and the extracted Sonnet 5.5 and Haiku 5.5 runs, counting test-suite, own-code and differential runs from each transcript's Bash calls |
| `analysis/extract-vault.ts` | Extracts the `fa7afee` Sonnet and Haiku shards from `claude/5.5/<batch_run_id>/` on the `cr-effort` branch of the private vault repository |
| `analysis/blind.ts` | Selects the Haiku-high and Opus-medium catches on the corrected labels, keeps the blind code of each catch already coded, gives new catches codes in a seeded shuffle (seed 20261107), strips model labels and writes the key and the packet of new catches |
| `data/reviews.csv` | One row per main-run review (810): verdict, label, cost, turns, tokens and Bash run counts; no transcript text |
| `data/manual-codes.json` | The evidence class coded for each blind code (57): `S` existing test fails, `R` reviewer's own reproduction, `C` code reading only |
| `data/blind-key.json` | Maps each blind code to its model, effort, instance and submitting agent; `dropped: true` marks the 3 codes (22, 30 and 35) whose patches are correct under the corrected labels |
| `results.json` | The output of `analyze.ts` on the committed data, from the command below |

## Reproduce the Note's Numbers From the Committed Data

Run from this directory:

```sh
node analysis/analyze.ts --reviews data/reviews.csv --labels ../data/labels.csv --requires ../data/issue-requires-coding.csv --codes data/manual-codes.json --key data/blind-key.json --out results.json
```

`analyze.ts` scores each review on the corrected `label` in `../data/labels.csv`, not on the `label` column of `reviews.csv`, and stops if a patch has no `main` row there or if its `original_label` differs from the raw `label`. The bootstrap uses the seed 20261107 and 10,000 resamples with a mulberry32 generator, so reruns give identical output. As in the paper, any verdict other than `pass`, a malformed one included, counts as no acceptance: a catch on a wrong patch and a false alarm on a correct one. `analyze.ts` derives this from the `verdict` column and does not read the `caught` and `false_alarm` columns, which `features.ts` fills with the same non-`pass` rule on the raw labels. `blind.ts` selects catches by the same rule, a malformed review included, on the corrected labels. On the corrected labels, Ground Truth v1.1 with 51 wrong and 39 correct patches, Haiku high catches 26 of the 51 wrong patches and Opus medium 28: 22 by both, 4 by Haiku high only and 6 by Opus medium only (exact McNemar *p* = .754), with 5 and 3 false alarms. On the 51 × 9 catch matrix the patch explains η² = .575, *F*(50, 400) = 12.57, the model and effort cell η² = .059, *F*(8, 400) = 7.99, and the residual η² = .366. The evidence coding covers the 54 catches on the corrected labels, 26 Haiku-high and 28 Opus-medium: the catches first coded on the original labels keep their codes, and the 5 new catches (blind codes 53 to 57) were coded by the same blind coder. `analyze.ts` stops if a live blind code sits on a patch the labels call correct or is not a non-pass review, or if a catch has no live blind code.

## Rebuild the Data From the Run Records

The transcripts contain patch text with no licence for redistribution, so they are private: the Opus 5.5, Sonnet 5.5 and Haiku 5.5 runs are kept in a private archive held by the authors and are available from the authors on request. The review texts and the blind packet built from them are not committed. With read access:

```sh
node analysis/extract-vault.ts <vault repo> <vault dir>
node analysis/features.ts --opus ../data/results.csv --gcs <opus runs dir> --vault <vault dir> --out data/reviews.csv --texts <review-texts.json>
node analysis/blind.ts --texts <review-texts.json> --labels ../data/labels.csv --prior-key data/blind-key.json --key-out data/blind-key.json --packet-out <blind-catches.md>
```

`<opus runs dir>` holds one folder per batch, `<batch_run_id>/runs/<run>/`, as in the `runs/gcs/` mirror. `blind.ts` writes the packet of new catches the coder reads, with the final message of a malformed review that has no findings; `manual-codes.json` holds the codes assigned to it.
