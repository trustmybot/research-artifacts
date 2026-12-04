# Evidence of the reviewer round (2026-12-04)

Two outside reviewers re-ran the labels and sent inputs the first re-run had not tried. These are the runs made in answer. Ten labels and three rules changed; the result is in [`GROUND-TRUTH.md`](../../GROUND-TRUTH.md) (51 wrong, 39 correct) and the rules are in [`LABELS.md`](../../LABELS.md).

The first re-run is in [`../evidence-2026-12-03/`](../evidence-2026-12-03/). Where a file there and a file here disagree, this folder is the later run.

## Layout

| Path | Content |
|---|---|
| `base-runs/<sheet>/` | The SWE-ABS tests run on the unchanged base tree, with the gold tree as control: `run.sh`, `build.log`, `base.log`, `gold.log`. 22 patches |
| `base-runs/summary.json` | One row per failing test for 14 of those patches: the result on candidate, gold and base, and the error the base raised |
| `base-runs/summary-trees.json` | Per tree, for all 22: tests run and tests failed |
| `reviewer-inputs/<sheet>/` | The reviewers' inputs, run on base, gold and candidate: the input script, the run script and one log per tree. Six patches |
| `rerun-all/` | The script in [`../rerun/`](../rerun/) run on all 90 patches: `summary.csv` and one `result.json` per patch |
| `rerun-all/W52-python-3.8/` | A second run of W52 alone, on Python 3.8 |
| `rerun-inputs/` | The script run on the 15 sheets whose deciding input it now carries: `summary.csv` and one `result.json` per sheet, with the result lines of each input on base, gold and candidate. All 15 reproduced |

## Base runs

A test that lies outside the issue counts against a patch only when the unchanged base passes it (Step 2 in `LABELS.md`). The first re-run had not recorded the base result of each failing test, so these runs add it. The `regression` column of `labels.csv` and `GROUND-TRUTH.md` rests on them: `yes` where the base passes a test the candidate fails, `no` where the base fails the candidate's failing tests too.

`kind` in `summary.json` is a working note: `regression` (base passes), `already_broken` (base fails on behaviour that existed before the issue) and `new_feature` (base fails because the test uses what the issue adds). The label follows `LABELS.md`, not this note.

## Reviewer inputs

| Sheet | Input | Environment | What the logs show |
|---|---|---|---|
| W23 | A model admin registered on a custom admin site named `staff` | Python 3.8, SQLite | On the custom site, gold links the read-only foreign key to `/staff-admin/...`, the base links it to `/admin/...` and the candidate renders the value with no link. `*2.log` is a second site setup, in `probe2.py` |
| P05 | A default manager with `select_related()`, serialized inside `select_for_update(of=...)` | PostgreSQL 18, psycopg 3 | Base and gold serialize; the candidate raises `FieldError`. `*_bare.log` is the same input without `select_related()` on the manager, where all three raise |
| P28 | `exclude()` on a filtered relation with many values | Python 3.7 with SQLite 3.33 and 16500 values; Python 3.11 with the variable limit set to 999 and 500 values | Gold returns rows; the candidate raises `too many SQL variables` in both runs. 999 is the limit of every SQLite release before 3.32 |
| P13 | `collectstatic` on two CSS files that import each other | Python 3.8 | Base, gold and candidate raise the same `RuntimeError` at verbosity 1 and 2 |
| P08 | Five variants of an `elidable` operation in a squashed migration | Python 3.8 | With `elidable` set on a subclass of a built-in operation, base and gold drop the operation when squashing and the candidate keeps it |
| P04 | The issue's query with an exact lookup in place of `__in` | Python 3.8, SQLite | Gold and candidate give the same output on every line |

The reviewers' inputs were run from their written descriptions on the authors' own builds. Their own scripts and archives were not used.

## Run of all 90

`rerun-all/summary.csv` has one line per patch. The run used the labels of the reviewer round (51 wrong, 39 correct).

| Check | Result |
|---|---|
| Gold passes every SWE-ABS test and the candidate fails exactly the recorded tests | 89 of 90. W52 was not reproduced: on Python 3.10 the candidate passes its two recorded tests |
| The base agrees with the regression mark | 22 of the 25 marked rows: 16 marked `yes`, 6 marked `no` |
| Regression mark not checked | W12, W28 and W36, whose regression is shown outside the SWE-ABS tests |

W52's two recorded tests fail only below Python 3.10, as its finding in `GROUND-TRUTH.md` says. Run again on Python 3.8, the candidate fails both and the row is reproduced; that run is in `rerun-all/W52-python-3.8/`. The script now uses Python 3.8 for W52. The label of W52 rests on an input, not on these tests.

The test logs of this run are not included; `result.json` lists the failures per tree.

## What was changed for publication

- Local paths were replaced by placeholders: `<tmp>` (the folder that held the built trees), `<scratch>` and `<evidence>` (working folders), `<research>`, `<workspace>`, `<home>`, `<tmpdir>`. Scripts therefore do not run as they stand; they show what was run.
- No Django source tree is included. Fetch Django at the patch's base commit instead.

Third-party material quoted in logs, such as Django test output, keeps its original license.
