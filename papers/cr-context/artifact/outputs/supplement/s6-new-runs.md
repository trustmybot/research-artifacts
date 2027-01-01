# S6. New Runs: Flip Rate, Noise Floor and Swap-In

Exploratory and descriptive: no Holm correction, and no filed hypothesis result changes. Labels: the label column of labels.csv: the main set for the 90 patches, the sensitivity set for the swapped-in patches; malformed verdicts count as reject. Repeat 1 of a patch, model and rung is its results.csv review and repeats 2 and 3 are its new-runs.csv flip_rate reviews; the tests_spec reference cell pairs cr-effort's Opus high main review (repeat 1) with its repeat review (repeat 2).

## Flip Rate

A patch is unstable when its runs do not all give the same reject flag; repeat_1_vs_2 compares the first two runs only, so every cell compares like for like. Shares are count of patches, estimate (Wilson 95% interval).

| Cell | Effort | Patches | Runs per patch | Unstable | Unstable wrong | Unstable correct | Repeat 1 vs 2 flips |
|---|---|---|---|---|---|---|---|
| opus_read_only | medium | 20 | 2 | 4 of 20, 0.200 (0.081 to 0.416) | 4 of 13, 0.308 (0.127 to 0.576) | 0 of 7, 0.000 (0.000 to 0.354) | 4 of 20, 0.200 (0.081 to 0.416) |
| opus_tests | medium | 20 | 2 | 3 of 20, 0.150 (0.052 to 0.360) | 3 of 13, 0.231 (0.082 to 0.503) | 0 of 7, 0.000 (0.000 to 0.354) | 3 of 20, 0.150 (0.052 to 0.360) |
| sonnet_read_only | high | 20 | 2 | 0 of 20, 0.000 (0.000 to 0.161) | 0 of 13, 0.000 (0.000 to 0.228) | 0 of 7, 0.000 (0.000 to 0.354) | 0 of 20, 0.000 (0.000 to 0.161) |
| sonnet_tests | high | 20 | 2 | 1 of 20, 0.050 (0.009 to 0.236) | 1 of 13, 0.077 (0.014 to 0.333) | 0 of 7, 0.000 (0.000 to 0.354) | 1 of 20, 0.050 (0.009 to 0.236) |
| haiku_read_only | high | 90 | 3 | 20 of 90, 0.222 (0.149 to 0.319) | 13 of 51, 0.255 (0.155 to 0.389) | 7 of 39, 0.179 (0.090 to 0.327) | 15 of 90, 0.167 (0.104 to 0.257) |
| haiku_tests | high | 90 | 3 | 22 of 90, 0.244 (0.167 to 0.343) | 16 of 51, 0.314 (0.203 to 0.450) | 6 of 39, 0.154 (0.072 to 0.297) | 15 of 90, 0.167 (0.104 to 0.257) |
| tests_spec (Opus high, cr-effort) | high | 20 | 2 | 0 of 20, 0.000 (0.000 to 0.161) | 0 of 13, 0.000 (0.000 to 0.228) | 0 of 7, 0.000 (0.000 to 0.354) | 0 of 20, 0.000 (0.000 to 0.161) |

## Noise Floor

On the 51 wrong patches; first_only_catches counts the wrong patches only the first condition rejects; exact_p is the exact two-sided McNemar p on the two discordant counts. Majority: the verdict at least 2 of a side's runs give; a side with one run is that run.

- `h4_haiku_tests_vs_read_only`: repeat 1 is published as tests_h4 of the corrected hypotheses; both sides have 3 Haiku runs.
- `haiku_vs_opus_tests`: repeat 1 is published as the exploratory cross_model haiku_vs_opus tests contrast; the Opus side uses repeat 1 only: Opus has repeats for 20 patches, not for all the wrong patches.
- `h3_haiku_tests_vs_tests_spec`: repeat 1 is published as tests_h3 of the corrected hypotheses; the tests_spec side uses repeat 1 only: no Haiku tests_spec review has a repeat.

| Contrast | First vs second | Runs compared | First only | Second only | Exact p |
|---|---|---|---|---|---|
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 1 (published) | 12 | 0 | 0.0005 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 1 vs 1 | 12 | 0 | 0.0005 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 1 vs 2 | 10 | 4 | 0.1796 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 1 vs 3 | 13 | 2 | 0.0074 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 2 vs 1 | 6 | 3 | 0.5078 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 2 vs 2 | 5 | 8 | 0.5811 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 2 vs 3 | 6 | 4 | 0.7539 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 3 vs 1 | 12 | 3 | 0.0352 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 3 vs 2 | 7 | 4 | 0.5488 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | repeat 3 vs 3 | 12 | 4 | 0.0768 |
| h4_haiku_tests_vs_read_only | haiku_tests vs haiku_read_only | majority | 7 | 3 | 0.3438 |
| haiku_vs_opus_tests | haiku_tests vs opus_tests | repeat 1 (published) | 10 | 3 | 0.0923 |
| haiku_vs_opus_tests | haiku_tests vs opus_tests | repeat 1 vs 1 | 10 | 3 | 0.0923 |
| haiku_vs_opus_tests | haiku_tests vs opus_tests | repeat 2 vs 1 | 5 | 7 | 0.7744 |
| haiku_vs_opus_tests | haiku_tests vs opus_tests | repeat 3 vs 1 | 10 | 6 | 0.4545 |
| haiku_vs_opus_tests | haiku_tests vs opus_tests | majority | 7 | 6 | 1.0000 |
| h3_haiku_tests_vs_tests_spec | haiku_tests vs haiku_tests_spec | repeat 1 (published) | 11 | 3 | 0.0574 |
| h3_haiku_tests_vs_tests_spec | haiku_tests vs haiku_tests_spec | repeat 1 vs 1 | 11 | 3 | 0.0574 |
| h3_haiku_tests_vs_tests_spec | haiku_tests vs haiku_tests_spec | repeat 2 vs 1 | 5 | 6 | 1.0000 |
| h3_haiku_tests_vs_tests_spec | haiku_tests vs haiku_tests_spec | repeat 3 vs 1 | 9 | 4 | 0.2668 |
| h3_haiku_tests_vs_tests_spec | haiku_tests vs haiku_tests_spec | majority | 7 | 5 | 0.7744 |

Haiku against its own repeats on the same rung and the same 51 wrong patches, the floor the contrasts are judged against.

| Rung | Runs compared | First only | Second only | Discordant | Exact p |
|---|---|---|---|---|---|
| read_only | repeat 1 vs 2 | 1 | 7 | 8 | 0.0703 |
| read_only | repeat 1 vs 3 | 4 | 5 | 9 | 1.0000 |
| read_only | repeat 2 vs 3 | 7 | 2 | 9 | 0.1797 |
| tests | repeat 1 vs 2 | 9 | 0 | 9 | 0.0039 |
| tests | repeat 1 vs 3 | 8 | 5 | 13 | 0.5811 |
| tests | repeat 2 vs 3 | 2 | 8 | 10 | 0.1094 |

## Swap-In

Pairing: harness/checks/main-draw.json replacements whose dropped patch is in the sensitivity label set; tests_spec reviews: cr-effort label-check-sensitivity-reviews.csv at each model's tests_spec effort in baseline.csv.

| Swapped in | Label | In place of | Replaced label |
|---|---|---|---|
| django__django-11964\|20250515_Refact_Agent | wrong | django__django-12858\|20251103_SalesforceAIResearch_SAGE_OpenHands | correct |
| django__django-14017\|20250515_Refact_Agent | correct | django__django-13964\|20251103_SalesforceAIResearch_SAGE_OpenHands | wrong |
| django__django-11206\|20251120_livesweagent_gemini-3-pro-preview | wrong | django__django-15930\|20251015_Prometheus_v1.2.1_gpt5 | wrong |

The nine cells with the swapped-in patches, as estimate (95% interval), and the change of each estimate against the published cell.

| Model | Rung | Wrong | Correct | Missed | False alarms | Miss | False alarm | J | Δ miss | Δ false alarm | Δ J |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Opus 5.5 | read_only | 51 | 39 | 21 | 2 | 0.412 (0.287 to 0.548) | 0.051 (0.014 to 0.169) | 0.537 (0.357 to 0.667) | 0.000 | 0.000 | 0.000 |
| Opus 5.5 | tests | 51 | 39 | 24 | 2 | 0.471 (0.341 to 0.605) | 0.051 (0.014 to 0.169) | 0.478 (0.300 to 0.613) | 0.000 | 0.000 | 0.000 |
| Opus 5.5 | tests_spec | 51 | 39 | 24 | 3 | 0.471 (0.341 to 0.605) | 0.077 (0.026 to 0.203) | 0.453 (0.268 to 0.592) | 0.020 | 0.000 | -0.020 |
| Sonnet 5.5 | read_only | 51 | 39 | 27 | 3 | 0.529 (0.395 to 0.659) | 0.077 (0.026 to 0.203) | 0.394 (0.212 to 0.537) | 0.020 | 0.000 | -0.020 |
| Sonnet 5.5 | tests | 51 | 39 | 25 | 5 | 0.490 (0.359 to 0.623) | 0.128 (0.056 to 0.267) | 0.382 (0.189 to 0.532) | 0.000 | 0.000 | 0.000 |
| Sonnet 5.5 | tests_spec | 51 | 39 | 25 | 5 | 0.490 (0.359 to 0.623) | 0.128 (0.056 to 0.267) | 0.382 (0.189 to 0.532) | 0.000 | 0.000 | 0.000 |
| Haiku 5.5 | read_only | 51 | 39 | 29 | 10 | 0.569 (0.433 to 0.695) | 0.256 (0.146 to 0.411) | 0.175 (-0.025 to 0.350) | 0.000 | -0.026 | 0.026 |
| Haiku 5.5 | tests | 51 | 39 | 19 | 12 | 0.372 (0.253 to 0.510) | 0.308 (0.186 to 0.464) | 0.320 (0.112 to 0.490) | 0.039 | -0.026 | -0.014 |
| Haiku 5.5 | tests_spec | 51 | 39 | 26 | 5 | 0.510 (0.377 to 0.641) | 0.128 (0.056 to 0.267) | 0.362 (0.171 to 0.513) | 0.020 | 0.000 | -0.020 |

The filed hypotheses' point estimates under the primary variant, published and with the swap-in.

| Hypothesis | Estimate of | Published | Swap-in | Δ |
|---|---|---|---|---|
| repo_h1_opus | paired difference in miss_rate, opus_tests_spec minus opus_read_only | 0.039 | 0.059 | 0.020 |
| repo_h2_opus | Youden J of opus_read_only | 0.537 | 0.537 | 0.000 |
| repo_h1_haiku | paired difference in miss_rate, haiku_tests_spec minus haiku_read_only | -0.078 | -0.059 | 0.020 |
| repo_h2_haiku | Youden J of haiku_read_only | 0.149 | 0.175 | 0.026 |
| tests_h1 | paired difference in miss_rate, opus_tests minus opus_tests_spec | 0.020 | 0.000 | -0.020 |
| tests_h2 | paired difference in miss_rate, opus_tests minus opus_read_only | 0.059 | 0.059 | 0.000 |
| tests_h3 | paired difference in miss_rate, haiku_tests minus haiku_tests_spec | -0.157 | -0.137 | 0.020 |
| tests_h4 | paired difference in miss_rate, haiku_tests minus haiku_read_only | -0.235 | -0.196 | 0.039 |
