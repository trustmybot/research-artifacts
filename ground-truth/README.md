# Ground truth: re-run script and evidence

This folder backs the labels in [`GROUND-TRUTH.md`](../GROUND-TRUTH.md): 51 of the 90 patches are wrong and 39 are correct. It holds three things:

| Folder | What it is |
|---|---|
| [`rerun/`](rerun/) | A script that re-runs any of the 90 patches from public inputs and compares the result with the recorded label |
| [`evidence-2026-12-03/`](evidence-2026-12-03/) | The scripts, logs and findings of the authors' own re-run of all 90 patches, finished on 2026-12-03 |
| [`evidence-2026-12-04/`](evidence-2026-12-04/) | The runs of the reviewer round: the SWE-ABS tests on the unchanged base, the reviewers' inputs on three trees, and the script's run on all 90 |

The evidence is the record the labels rest on. The script is a cleaner way to repeat the test runs; what it checks and what it leaves out is stated in [`rerun/README.md`](rerun/README.md).

## What changed on 2026-12-04

Two outside reviewers re-ran the labels. Ten labels changed and the count moved from 55 wrong and 35 correct to 51 and 39:

| Change | Sheets | Why |
|---|---|---|
| wrong to correct | W04, W13, W15, W22, W25, W27, W37 | The tests they fail lie outside the issue and fail on the unchanged base too (W37: the tests pin a gold result the issue itself calls wrong) |
| correct to wrong | W23, P05, P28 | A reviewer's input gives a right result on gold and a wrong one or an error on the candidate |

The first-day evidence was not rewritten. Where a file in `evidence-2026-12-03/` gives a verdict for one of these ten patches, the later folder and `GROUND-TRUTH.md` are the result.

## Environments

Most patches need only Python and the SQLite that ships with it. Five rest on a run in another environment:

| Sheet | Needs | Why |
|---|---|---|
| W12 | A MySQL server | The deciding input connects through an option file |
| W24 | Python 3.7 | Its Django version is too old to run on Python 3.8 |
| W52 | Python 3.8 | Its two failing SWE-ABS tests fail only below Python 3.10; on 3.10 the candidate passes them. The label rests on an input, not on these tests |
| P05 | A PostgreSQL server | The deciding input uses `select_for_update(of=...)`, which needs a database with row locks |
| P28 | SQLite with the 999-variable limit (releases before 3.32), or a newer one with the limit lowered | The deciding input fails only past that limit |

This folder is maintained here and is not listed in `MANIFEST.json`.
