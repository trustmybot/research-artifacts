# Re-run a ground-truth patch

`fetch.py` downloads the public inputs of a patch and `rerun.py` builds three Django trees (base, gold, candidate), runs the SWE-ABS tests on each and compares the result with the row recorded in `expected.json`.

## What it checks

For each patch the script reports "reproduced" when all of these hold:

1. The gold tree passes every SWE-ABS test.
2. The candidate tree fails exactly the tests named in the row, or none if the row names none.
3. Where the row has a `regression` mark, the base tree agrees with it: for `yes`, the base passes at least one test the candidate fails; for `no`, the base fails every test the candidate fails.

Check 3 is what Step 2 of `LABELS.md` turns on: a failing test outside the issue counts against a patch only when the unchanged base passes it. `result.json` lists the base result of each failing test.

## What it leaves out

- **Deciding inputs.** The inputs behind Step 3 labels and behind the findings are not ported into the script: `probes.json` has no probes. Those inputs and their logs are in [`../evidence-2026-12-03/`](../evidence-2026-12-03/) and [`../evidence-2026-12-04/`](../evidence-2026-12-04/). For a patch whose label rests on an input, "reproduced" here does not confirm the label.
- **Three regressions the tests do not show.** For W12, W28 and W36 the SWE-ABS test fails on the base too, and the regression is shown another way: by an input on a MySQL server (W12), by Django's own tests (W28) and by an input (W36). `probes.json` marks them, and the script reports check 3 as "not checked" for them.
- **Other environments.** The script runs on the SQLite that ships with Python. It does not start MySQL or PostgreSQL and does not lower SQLite's variable limit, so the deciding inputs of W12, P05 and P28 need a run by hand; see [`../README.md`](../README.md).
- **Inside or outside the issue.** Whether a failing test lies inside the issue (Step 1) is a reading of the issue text. The script cannot make it.

## Status

The script was run on all 90 patches on 2026-12-04. The results are in [`../evidence-2026-12-04/rerun-all/`](../evidence-2026-12-04/rerun-all/).

| Check | Result |
|---|---|
| Gold passes, candidate fails the recorded tests | 89 of 90 in the run of all 90. The other, W52, ran on Python 3.10, where the candidate passes its two recorded tests; they fail only below 3.10. With the Python 3.8 override now in `probes.json`, W52 was reproduced in a run of its own |
| Regression mark against the base | Reproduced for 22 of the 25 marked rows: 16 marked `yes` and 6 marked `no` |
| Regression mark, not checked | 3 rows: W12, W28 and W36 |

No run of all 90 has been made since the W52 override was added.

## Files

| File | Content |
|---|---|
| `expected.json` | The 90 rows of `GROUND-TRUTH.md`: sheet, instance, agent, label, rule, overlay, regression mark, failing SWE-ABS tests, inefficiency, base commit, candidate patch URL and hashes. Built from commit `25f9cbe` of the labels |
| `fetch.py` | Downloads Django at each base commit, the gold patch and SWE-ABS test patch from the `OpenAgentLab/SWE-Bench_Verified_ABS` dataset, and the candidate patch; checks the hashes |
| `rerun.py` | Builds the trees, runs the tests, writes logs and a summary |
| `probes.json` | Per-sheet overrides (W24 uses Python 3.7 and W52 Python 3.8; W12, W28 and W36 show their regression outside the SWE-ABS tests) and a slot for deciding inputs, empty for now |

## Requirements

- A recent Python 3 to run the two scripts (standard library only), plus `git`, `patch` and `curl`.
- One virtual environment per Django generation under `envs/`: `envs/py3.8` for Django before 4.1 and for W52, `envs/py3.10` for 4.1 and later, and `envs/py3.7` for W24. Do not install Django into them; the script puts each tree on `PYTHONPATH`.
- In each environment: `asgiref pytz sqlparse jinja2 pyyaml pillow docutils tblib bcrypt argon2-cffi tzdata numpy`, plus `backports.zoneinfo` on 3.8 and 3.7.

## Run

```bash
python3 fetch.py --sheets P24,W41
```

```bash
python3 rerun.py --sheets P24,W41 --jobs 4
```

Leave out `--sheets` to take all 90. Other options: `--cache`, `--work`, `--envs`, `--out`, `--probes`, `--keep-trees`.

## Output

- `results/<sheet>/tests-base.log`, `tests-gold.log`, `tests-candidate.log`: the test runs.
- `results/<sheet>/result.json`: Django and Python version, how each patch applied, failures per tree, the base result of each test the candidate fails (`pass`, `fail` or `not run`), the regression seen and whether the record was reproduced.
- `results/summary.csv`: one line per patch.

`rerun.py` exits with status 1 when any patch is not reproduced.

## Adding a deciding input

Add an entry under `probes` in `probes.json`, keyed by sheet, and put its file in `probes/<sheet>/`. Kind `script` runs a standalone script on the three trees; kind `test` copies a test module into each tree and runs it. Lines that start with `RESULT ` are compared across trees, against the entry's `expect` (`gold_vs_candidate`, `base_vs_gold`).
