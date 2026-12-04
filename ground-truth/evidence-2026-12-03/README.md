# Evidence of the re-run of all 90 patches (2026-12-03)

These are the scripts, logs and findings of the re-run that the labels in [`GROUND-TRUTH.md`](../../GROUND-TRUTH.md) rest on. Each of the 90 patches was built as three Django trees (base, gold, candidate), the SWE-ABS tests were run on them, and the inputs that decide a label were run on all three.

Ten labels changed after this re-run, in the reviewer round of 2026-12-04. Its runs are in [`../evidence-2026-12-04/`](../evidence-2026-12-04/); where a verdict here differs from `GROUND-TRUTH.md`, the later folder and `GROUND-TRUTH.md` are the result.

The files are working records, kept as they were written. They are not one pipeline: batches differ in layout and script names. To repeat the work on a patch, use [`../rerun/`](../rerun/) or the steps in the labels' re-evaluation guide, and read the files here for the exact input and the output we saw.

## Layout

| Path | Content |
|---|---|
| `audit/out/b1.json` to `b16.json` | First pass, one row per patch (90 rows in 16 batches): the tests run on gold, candidate and base, the inputs tried, and a first verdict on the recorded label |
| `audit/evidence/<sheet>/` | First pass, per patch: build and run scripts, the input scripts (`probe_*.py`) and their logs on each tree |
| `audit/verify/` | Second look at the patches whose first verdict was not "confirmed" |
| `audit/reverify/group1.json` to `group4.json` | Independent re-check of all 90 (one row per patch): commands run, logs, and any difference from the first pass |
| `audit/reverify/<sheet>/`, `audit/reverify/scripts/` | Scripts and logs of that re-check |
| `audit/rerun2/` | Two later runs: W12 against MySQL, and W15 |
| `compare/group1.json` to `group6.json` | Gold comparison of all 90 (one row per patch): every way the candidate differs from the gold patch, by kind (result, work, scope, form), with the input that shows it |
| `compare/<sheet>/` | Input scripts and logs of the gold comparison; `compare/BRIEF.log` is the instruction it followed |
| `efficiency/measure/` | Measured cost of the reported inefficiencies (P01, P13, P24, P28, W33), with `results.json` |
| `p05_rerun.sh`, `p24-rerun.log`, `p24_pivot.py` | Final runs for P05 and P24 |
| `audit/fetch.sh`, `audit/build.py`, `prepared/build.py` | Helpers that fetched inputs and built the tables |

## How to read a verdict

The verdicts in `audit/out/` are first-pass notes, not the labels. The labels were settled afterwards, from the re-check, the gold comparison and the final runs, and are in `GROUND-TRUTH.md`. Where a file here and `GROUND-TRUTH.md` differ, `GROUND-TRUTH.md` is the result.

## What was changed for publication

- Local paths were replaced by placeholders: `<tmp>` (the folder that held the built trees), `<scratch>` and `<evidence>` (working folders), `<private-packets>` (the per-patch input packets), `<research>`, `<workspace>`, `<home>`. Scripts therefore do not run as they stand; they show what was run.
- Copies of the Django source tree were removed. Fetch Django at the patch's base commit instead.
- Left out: the per-patch dossiers and the files with reviewer feedback text and per-review verdicts from the review studies, and draft copies of `GROUND-TRUTH.md` and `LABELS.md`. The dossiers and packets quote patch text and review output that this repository does not redistribute.

Third-party material quoted in logs, such as Django test output, keeps its original license.
