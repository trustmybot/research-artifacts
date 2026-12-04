# Re-run a ground-truth patch

`fetch.py` downloads the public inputs of a patch and `rerun.py` builds three Django trees (base, gold, candidate), runs the SWE-ABS tests on each and compares the candidate's failures with the row recorded in `expected.json`.

## Status

- The script has been tried on four patches only (P24, P29, W03, W41), for the SWE-ABS tests. All four matched the record. It has not been run on the other 86.
- It checks the SWE-ABS tests only. The deciding inputs behind Step 3 labels and behind the findings are not ported into it: `probes.json` has no probes. Those inputs and their logs are in [`../evidence-2026-12-03/`](../evidence-2026-12-03/).
- So a "reproduced" result here means the candidate fails exactly the recorded SWE-ABS tests and the gold tree fails none. For a patch whose label rests on a proven input (P01, P12, P19, P24, P25), that alone does not confirm the label.

## Files

| File | Content |
|---|---|
| `expected.json` | The 90 rows of `GROUND-TRUTH.md`: sheet, instance, agent, label, rule, failing SWE-ABS tests, base commit, candidate patch URL and hashes. Built from commit `7b1d75d` of the labels |
| `fetch.py` | Downloads Django at each base commit, the gold patch and SWE-ABS test patch from the `OpenAgentLab/SWE-Bench_Verified_ABS` dataset, and the candidate patch; checks the hashes |
| `rerun.py` | Builds the trees, runs the tests, writes logs and a summary |
| `probes.json` | Per-sheet overrides (W24 uses Python 3.7) and a slot for deciding inputs, empty for now |

## Requirements

- A recent Python 3 to run the two scripts (standard library only), plus `git`, `patch` and `curl`.
- One virtual environment per Django generation under `envs/`: `envs/py3.8` for Django before 4.1, `envs/py3.10` for 4.1 and later, and `envs/py3.7` for W24. Do not install Django into them; the script puts each tree on `PYTHONPATH`.
- In each environment: `asgiref pytz sqlparse jinja2 pyyaml pillow docutils tblib bcrypt argon2-cffi tzdata numpy`, plus `backports.zoneinfo` on 3.8 and 3.7.
- W12's deciding input needs a MySQL server; its SWE-ABS tests do not.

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
- `results/<sheet>/result.json`: Django and Python version, how each patch applied, failures per tree, and whether the record was reproduced.
- `results/summary.csv`: one line per patch.

`rerun.py` exits with status 1 when any patch is not reproduced.

## Adding a deciding input

Add an entry under `probes` in `probes.json`, keyed by sheet, and put its file in `probes/<sheet>/`. Kind `script` runs a standalone script on the three trees; kind `test` copies a test module into each tree and runs it. Lines that start with `RESULT ` are compared across trees, against the entry's `expect` (`gold_vs_candidate`, `base_vs_gold`).
