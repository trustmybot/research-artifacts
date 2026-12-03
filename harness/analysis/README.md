# Analysis library

The statistics, data handling and name registries every new study analysis uses, and `analyze.ts`, which runs a [study manifest](../README.md#study-manifest)'s `analysis` section. The section's fields and the `results.json` it writes are in [The analysis section](../README.md#the-analysis-section) and [Analysis library](../README.md#analysis-library).

| File | Holds |
|---|---|
| `stats.ts` | Tests and intervals: Wilson, Newcombe, Tango, McNemar, Wilcoxon signed-rank, percentile and BCa bootstraps, Holm, kappa, quantiles |
| `data.ts` | The CSV reader, the label join, exclusions and limit re-run filtering, and outcome coding of each verdict as reject or accept |
| `metrics.ts` | The library's first registries: metrics on scored reviews, reducers over repeats, paired tests and agreement |
| `registry.ts` | The names a manifest may use: `studyMetrics` and `studyTests` |
| `schema.ts` | Checks a manifest's `analysis` section against those registries |
| `run.ts` | Builds the cells and computes every metric, hypothesis, Holm family, contrast, reducer and tally |
| `analyze.ts` | The command line: reads a manifest and writes `results.json` |
| `index.ts` | Re-exports `stats.ts`, `data.ts` and `metrics.ts` |

## Names a manifest may use

| Kind | Names |
|---|---|
| Metrics with a pairing, usable in a hypothesis or contrast | `miss_rate`, `catch_rate` and `false_alarm_rate` (yes/no, on wrong or correct patches), `reject_rate` and `ran_tests` (yes/no, on every patch), `cost_usd` and `wall_minutes` (numeric) |
| Other metrics | `balanced_accuracy`, `youden_j`, `confusion`, `precision`, `recall`, `accuracy`, `f1` and `mcc` (percentile bootstrap intervals), `cost_summary`, `cost_per_catch`, `units`, `label_counts`, `verdict_counts` |
| Hypothesis tests | `mcnemar` (exact; any side), `tango_noninferiority` (needs `margin`; `less` or `greater`), `geometric_mean_ratio` (BCa interval and Wilcoxon p against `margin`; `less` or `greater`), `youden_above_zero` (one `cell` and no metric; `greater` only; Youden J with its Newcombe method-10 interval, and as `p` the one-sided level at which that interval's lower bound is 0, so Holm can rank it) |
| Contrast-only tests | `mean_difference` (percentile bootstrap of the mean paired difference), `paired_spread` (median absolute difference and root mean square log ratio), `column_match` (pairs whose rows agree on `column`), `youden_difference` (no metric; Youden J of first minus second over every patch, with a Newcombe paired interval per label stratum combined by MOVER, and both strata's paired tables) |
| Reducers | `flip_rate`, `majority_vote` |

A wrong patch is the positive class and a rejection the flag. `miss_rate` pairs on a miss, so a `mcnemar` with `"sided": "less"` on `[high, low]` claims `high` misses less. Rates carry a Wilson interval at the manifest's `z`.

## Adding a name

Add a metric to `studyMetrics` or a test to `studyTests` in `registry.ts`, with a test in `harness/test/`. The schema reads both registries, so the new name is valid in a manifest at once. Keep the published analyses' code under `papers/` and `osf/` unchanged: `harness/test/osf-pins.test.ts` pins the files filed studies import.
