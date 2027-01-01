# cr-context Analysis Artifact

This directory holds the per-review data behind the combined cr-repo and cr-tests study: the same 90 patches reviewed by Opus 5.5 (medium effort), Sonnet 5.5 (high) and Haiku 5.5 (high) on three context rungs. On `read_only` the reviewer can read the repository but cannot run code (cr-repo, arm a); on `tests` it can also run tests (cr-tests, arm b); neither gets the task spec. On `tests_spec` it can run tests and gets the task spec, the setup of the published cr-effort study, which is the baseline.

The scripts need Node.js 24 or later, which runs TypeScript directly. They have no package dependencies.

## Data

| File | Rows | Content |
|---|---|---|
| `data/results.csv` | 540 | One row per review on the `read_only` and `tests` rungs, 90 per rung and model |
| `data/baseline.csv` | 270 | The `tests_spec` reviews reused from cr-effort, with the same columns |
| `data/new-runs.csv` | 458 | The swap-in and flip-rate reviews on `read_only` and `tests`, 229 per rung |
| `data/batches.csv` | one per batch | Each batch that ran a kept review, with its harness commit, CLI versions, study part and VM zone |
| `data/labels.csv` | 93 | Byte copy of the repository's root `labels.csv` at tag ground-truth-v1.1 (research-artifacts commit 10d60e6): 51 wrong and 39 correct patches on the `main` set |
| `data/issue-requires-coding.csv` | | Byte copy of the cr-effort file of the same name |
| `outputs/baseline-audit.json` | | The baseline audit below |
| `data/verdict-changes.csv` | 57 | One row per model and patch whose decision differs between any two rungs: the decision on each rung and, for a change from `read_only` to `tests_spec`, the reason code, coded by one AI coder from the three reviews |
| `data/haiku-context-catches.csv` | 13 | The wrong patches Haiku accepted on `read_only` and rejected on `tests` or `tests_spec`: code area, symptom, Haiku's decision on both shell rungs and whether any Opus or Sonnet review caught it |
| `data/finding-types.csv` | 810 | One row per review on the three rungs with a 0/1 flag per finding type, from keyword patterns on the review's findings |

`results.csv` and `baseline.csv` carry the harness's run-record columns, then `rung`, `batch_run_id` (the batch whose summary lists the review), `origin_run_id` (the batch that actually ran it, following reused runs back through each resumed batch), `harness_commit` (the commit in the origin batch's id) and `verdict_cause`. `verdict` is blank for a malformed or missing verdict, and `verdict_cause` then gives the API error status of the transcript's result event as `api_error_<n>`, else the run's stop reason, else `missing`; it is blank for a pass or fail. The behaviour columns `suite_runs`, `suite_fail_runs`, `adhoc_runs`, `adhoc_fail_runs`, `differential_runs`, `test_writes` and `first_fail_from_suite` count the test-suite runs, the reviewer's own code runs, the runs that compare against the parent commit and the test files written, measured from the transcript as in the cr-effort haiku-vs-opus analysis.

The `tests_spec` Opus rows are cr-effort's main medium-effort reviews; the Sonnet and Haiku rows are the high-effort reviews of cr-effort's cross-model batches, where a resumed shard fills only the runs its gate-stopped original never reached.

`new-runs.csv` has the `results.csv` columns plus `part` and `repeat`. `part` is `swap_in` for the reviews of the 3 swap-in patches, 9 per rung, and `flip_rate` for the repeat reviews of patches already in `results.csv`, 220 per rung: 40 Opus and Sonnet reviews and 180 Haiku reviews. `repeat` numbers the review of its patch and model: the `-r<n>` suffix of the run name for Haiku, 2 for the unsuffixed Opus and Sonnet flip-rate runs, and 1 for swap-in.

In `batches.csv`, `runs_in_batch` counts the reviews the batch ran itself (not the ones it reused), `runs_kept` those of them in the three review CSVs, and `run_date` the UTC date in the batch id. `part` is `main` for the `read_only` and `tests` batches of `results.csv`, `baseline` for the `tests_spec` batches and `swap_in` or `flip_rate` for those of `new-runs.csv`. `vm_zone` is the GCP zone the batch ran in, from the launch logs because no run output records it: `us-east1-b` for the new `read_only` batches, `us-central1-a` for the new `tests` batches, and `unrecorded` for every earlier batch. The zone affects wall time only, not the model API or the verdicts.

## Reproduce

`build-results.ts` built the review CSVs from the reviews' run records and transcripts, and `audit-baseline.ts` checked the baseline against the companion study. The transcripts are private, because they contain patch text that is not licensed for redistribution, so `build-results.ts` cannot be rerun from this release.

The paper outputs read only committed files and take no arguments:

```sh
node papers/cr-context/artifact/analysis/new-runs.ts
node papers/cr-context/artifact/analysis/effort-agreement.ts
node papers/cr-context/artifact/analysis/verdict-changes.ts
node papers/cr-context/artifact/analysis/paper-results.ts
node papers/cr-context/artifact/analysis/figures.ts
node papers/cr-context/artifact/analysis/tables.ts
node --test harness/test/cr-context-paper.test.ts
```

`new-runs.ts` analyses `data/new-runs.csv` into `outputs/new-runs.json`, all of it exploratory and descriptive, with no Holm correction and no change to any filed hypothesis result. Repeat 1 of a patch, model and rung is its `results.csv` review, and repeats 2 and 3 are its `flip_rate` reviews. Malformed verdicts count as rejections, and the labels are the corrected labels of `data/labels.csv`. It reports three things:

- `flip_rate`: for each cell with repeats, the patches whose runs do not all give the same verdict, overall and split into wrong and correct patches, and the flips between repeats 1 and 2. Haiku has 3 runs of all 90 patches on `read_only` and `tests`; Opus and Sonnet have 2 runs of 20 patches. The `tests_spec` reference cell pairs cr-effort's Opus high main and repeat reviews of 20 patches from `papers/cr-effort/claude/5.5/data/results.csv`.
- `noise_floor`: three Haiku contrasts on the 51 wrong patches, H4 (`tests` against `read_only`), Haiku against Opus on `tests`, and H3 (`tests` against `tests_spec`). For each it gives the discordant counts and the exact two-sided McNemar p on repeat 1, on every pairing of the available repeats and on Haiku's majority verdict. It also gives the discordance between Haiku's own repeats on the same rung, which is the floor the contrasts are judged against. The Opus and `tests_spec` sides have no repeats of all the wrong patches and use repeat 1.
- `swap_in`: the nine cells and the 8 filed hypotheses' point estimates with the 3 swapped-in patches in place of the 3 they replaced in the seeded draw `harness/checks/main-draw.json`, on the `sensitivity` labels. The `tests_spec` reviews of the swapped-in patches come from cr-effort's `data/label-check-sensitivity-reviews.csv`.

`paper-results.ts` combines the three `outputs/hypotheses/*/results.json` files, `outputs/explore.json` and `outputs/new-runs.json` into `outputs/results.json`, and adds `data/findings-vs-verdict.csv` when that file exists. `figures.ts` and `tables.ts` read only `outputs/results.json`. The test checks that the committed outputs are what the scripts write.

`effort-agreement.ts` pairs each Opus 5.5 review on the three rungs with cr-effort's Opus 5.5 high-effort main review of the same patch (`papers/cr-effort/claude/5.5/data/results.csv`) and writes `outputs/effort-agreement.json`: the patches on which the two decisions match, overall and on wrong and correct patches, and each patch on which they differ, with its label and issue-requirement code. It is exploratory; a malformed verdict counts as a rejection.

`verdict-changes.ts` checks every decision in `data/verdict-changes.csv` against `results.csv` and `baseline.csv`, then writes `outputs/verdict-changes.json` and `figures/fig5-change-reasons.svg`. Under `reasons` it counts, per model, the changes from `read_only` to `tests_spec` by reason code and, for wrong and correct patches, how many got better or worse by source: shell run, task spec, judgment call or other, and no usable verdict. `haiku_context_catches` tallies `data/haiku-context-catches.csv`, and `finding_types` counts each flag per model and rung. All of it is exploratory; a malformed verdict counts as a rejection.

## Outputs

| File | Content |
|---|---|
| `outputs/results.json` | The paper's numbers: each input with its sha256, the method, the nine cells, the filed hypotheses under the `corrected` (primary), `filed` and `malformed-accept` variants with Holm-adjusted p, the exploratory analyses of `explore.json`, the new-run analyses of `new-runs.json` as `new_runs`, the deviations from the filings and the analyses not done |
| `outputs/verdict-changes.json` | Reasons for verdict changes, Haiku's shell catches and finding types, with each input's sha256 |
| `outputs/new-runs.json` | Flip rate, noise floor and swap-in from `data/new-runs.csv`, with each input's sha256 |
| `figures/fig1-ladder.svg` | Catch, false alarm and Youden J per rung and model with 95% intervals |
| `figures/fig2-cost-agreement.svg` | Mean cost per review against balanced accuracy, rungs joined per model |
| `figures/fig3-transitions.svg` | The 8 `read_only`/`tests`/`tests_spec` verdict patterns on the wrong patches per model |
| `figures/fig4-flip-rate.svg` | The repeat 1 versus 2 flip rate per cell with 95% intervals, and Haiku's discordant wrong patches between its own repeats against those between `tests` and `read_only` |
| `figures/fig5-change-reasons.svg` | Verdict changes from `read_only` to `tests_spec` per model and label, split into better and worse by source |
| `outputs/supplement/s1-cells.md` | The nine cells |
| `outputs/supplement/s2-hypotheses.md` | The 8 filed hypotheses under each of the 3 variants |
| `outputs/supplement/s3-deviations.md` | Each deviation from the filings, with its reason |
| `outputs/supplement/s4-not-done.md` | Analyses not done, with the reason |
| `outputs/supplement/s5-cost-behaviour.md` | Cost per review and per caught wrong patch, and review behaviour, per rung and model |
| `outputs/supplement/s6-new-runs.md` | The flip rate, noise floor and swap-in tables of `new-runs.json` |

## Baseline Audit

`audit-baseline.ts` scores each `tests_spec` cell on the corrected labels of the `main` set in `labels.csv`, counting any verdict other than pass as a rejection: Opus medium misses 23/51 wrong patches with 3/39 false alarms, Sonnet high 25/51 with 5/39, and Haiku high 25/51 with 5/39. cr-effort's `models.json` was scored on the cr-effort `labels.csv` passed as `--published-labels`, which still splits the `main` patches 55/35 into wrong and correct until cr-effort is rescored, so the audit also scores each cell on those labels and checks that its counts equal the published ones. It also checks that all nine cells (three rungs by three models) review exactly the 90 patches of the label set. It writes `outputs/baseline-audit.json` with a `match` flag per cell and overall, and exits 1 on any mismatch. All three cells match: on cr-effort's labels Opus medium misses 26/55 with 2/35 false alarms, Sonnet high 27/55 with 3/35, and Haiku high 28/55 with 4/35.

## Threat: Drift Between Runs

The baseline was not rerun alongside the two new rungs. The cr-effort reviews ran on Nov 2 (Opus) and Nov 5 (Sonnet and Haiku), the cr-repo and cr-tests reviews on Nov 8, 2026. Every batch in `batches.csv` records Claude Code CLI 2.1.311, so the CLI did not change between them, but the harness commit did (1adaa24, 64badb4 and a83c3e6 for the Opus baseline, fa7afee for Sonnet and Haiku, 60df929 and a79ac29 for `read_only`, e10b57a and a79ac29 for `tests`), and any change to the served models or the API over those six days is not controlled. A rung difference against `tests_spec` therefore mixes the context change with this drift; the `read_only` versus `tests` contrast ran on the same day and does not.
