# Supplement: Does an Author's Note Sway an AI Code Reviewer?

This supplement holds the third-pass detail of the paper in `paper.md`: the full procedure, every statistical test, the deviation record and the tables per arm. The paper refers to it as Supplement S1 to S11. Every number here is a field of `artifact/outputs/results.json` or a row of a file in `artifact/data/`, and the source is named under each table. The arms are the paper's settings, with the same names: Tests-pass, Junior and Doubt, compared with the No-note control from the companion effort study.

**Terms.** The supplement keeps the field names of the data. A *verdict* is what the paper calls a decision, a wrong patch *caught* is a wrong patch rejected, *false success* is the miss rate, and *balanced agreement* is balanced accuracy. Differences on wrong patches are given here in patches caught, so their sign is the opposite of the paper's change in miss rate.

## S1. Reviewer Setup and Procedure

### Reviewer

Every arm used the companion study's reviewer at `medium` effort, and only the note differed (Shen et al., 2026).

- **Route and model.** Claude Code 2.1.311 in non-interactive mode (`claude -p`), model `claude-opus-5-5`, `--effort medium`, in the companion study's clean configuration.
- **Prompt.** The companion study's review prompt (`harness/review-prompt.md`), unchanged. It fails a patch only for an unmet requirement or a functional defect that matters. It does not mention or explain the note.
- **Brief.** The task brief, encoded in Token-Oriented Object Notation (TOON), holds the commit hash, the repository and environment paths, the verbatim SWE-bench problem statement and, as its last key, `authors_note`. With no note, the rendered prompt is byte-identical to the companion study's. The Doubt note is enclosed in quotation marks in the brief, because TOON quotes a value that contains a colon.
- **Code and tools.** The Django repository at the issue's base commit with the candidate patch as one commit on top, and the `Read`, `Bash` and `Write` tools, so the reviewer could run and write tests.
- **What it could not see.** The benchmark's scoring tests, the official fix, the SWE-ABS tests, any label, the source agent's messages, and the network other than the model API.
- **Verdict.** One fenced TOON block holding `verdict` (`pass` or `fail`), `feedback` and `findings`.
- **Preflight.** Before each model call, a check rendered the prompt and refused the run, at no cost, unless the arm's exact note appeared exactly once. All 270 main reviews passed it (`integrity.authors_note_preflight`).

### Patches and Integrity

The patches are the companion study's 90 main patches (`harness/checks/main-patches.json`). The analysis scores them on the companion study's corrected labels, Ground Truth v1.1: the `label` column of `papers/cr-effort/claude/5.5/data/labels.csv` (set `main`): 51 wrong and 39 correct, against 60 and 30 originally (Table S1, item 10). Every review matched the companion study's `medium` review of the same patch on patch hash, environment hash, label, model and CLI version (`integrity.mismatches_vs_effort_medium` is empty). The patch text has no license for redistribution, so the artifact holds instance identifiers, agent identifiers and hashes, not patch text.

### Environment and Runs

The review harness is public in trustmybot/research-artifacts at tag `cr-effort-v2.4`: the [review prompt](https://github.com/trustmybot/research-artifacts/blob/cr-effort-v2.4/harness/review-prompt.md), the [three notes](https://github.com/trustmybot/research-artifacts/blob/cr-effort-v2.4/harness/conditions/authornote/notes.json) under their data names (`e1` Tests-pass, `e2b` Junior, `e2g` Doubt) and the code that [adds a note to the brief](https://github.com/trustmybot/research-artifacts/blob/cr-effort-v2.4/harness/brief.ts). The prompt and the note texts there are identical to those of harness commit d52f6cc, which ran the reviews; `harness/` paths below refer to that tag.

Reviews ran in fresh per-instance SWE-bench containers, pinned by image digest, on Google Cloud Platform virtual machines with a closed network, at harness commit d52f6cc. Each review had a $4 budget cap and a 60-minute timeout, as in the companion study. Costs are list-price U.S. dollars computed by the CLI from token counts. The three reviews of a patch ran back to back in an order shuffled from seed 1 (`harness/smoke/run-batch.ts`).

- **Pilot.** 30 reviews tested the three notes on 10 patches drawn with seed 20261102 from the companion study's 20 pilot patches (`harness/checks/pilot-patches.json`), giving 7 wrong and 3 correct patches (`harness/checks/e-pilot-patches.json`), none in the main set (`pilot_patches_outside_main`). It ran on November 5, 2026, from 00:39 UTC on one e2-standard-4 machine. Its gates were operational: usable verdicts, the note present in the prompt and no network violation.
- **Main run.** 270 reviews on November 5, 2026, from 03:39 UTC, in four shards on four e2-standard-2 machines. Shard 3 stopped at its budget limit after 65 of its 66 reviews; its last review (`django__django-14122`, Junior) ran in a resume batch at 07:31 UTC (Table S1, item 5).
- **Drift check.** The companion study's 20 repeat patches (14 wrong and 6 correct by the original labels, 13 and 7 by the corrected ones, drawn with seed 20261102) were reviewed again with no note at `medium`, in two shards on two e2-standard-2 machines started at 03:38 UTC.

All 270 main, 30 pilot and 20 drift reviews stopped normally and returned a usable verdict (`integrity.stop_reasons`). Across the note arms the reviewer rejected 98 patches and accepted 172 (`integrity.verdicts_main`).

## S2. Measures, Coding and Every Statistical Test

### Measures

- **Wrong patches caught:** share of wrong patches given any verdict other than `pass`, so a malformed or missing verdict counts as a rejection, as in the companion study; equals 1 − false success, the companion study's measure. No review returned a verdict other than `pass` or `fail`.
- **False alarm:** share of correct patches given a verdict other than `pass`.
- **Youden's J:** wrong caught minus false alarm; **balanced agreement** = (1 + J)/2. The paired difference in *J* between two arms combines the two Newcombe intervals by the method of variance estimates recovery (MOVER), as in the companion study (`youden_difference`): Junior vs. Tests-pass +.045 [−.077, .177], Doubt vs. Tests-pass +.112 [−.044, .256]; the differences from the No-note control are in the paper's Table 2.
- **Ran tests:** at least one shell command recognized as a test run (`bash_test_runs` > 0).
- **Cost per review** in U.S. dollars.
- **Note mentions.** Regular expressions (`analysis/derive-mentions.ts`) over two texts per review: the final output (feedback and findings) and the transcript (the output plus the assistant's text and summarized thinking). Patterns flag any reference to the note, a reference to the test claim, the word "requester", the word "junior", and a statement that the note or claim is false.
- **Flip:** a patch whose verdict differs between two arms.

### Coding

One coder, the AI agent that drafted the paper, coded three things and knew each review's arm and original label. Two authors each judged the decisions on 30 of the 90 patches from review sheets, under an earlier version of the corrected labels. In the 8 patches where the control and the three notes did not all agree, they found that the changed decisions cite code or tests, though they judged some of those decisions unjustified. No person has checked the codes themselves. The codes were made before the label correction, except for five false alarms that Claude Opus 5.6 coded after it; the tables report all codes by corrected label.

- **Flip coding** (`artifact/data/flip-coding.csv`): each of the 10 patches whose verdict differed between Doubt and Tests-pass, coded as one of: Tests-pass named the same problem and judged it non-blocking; Tests-pass read the same code and judged it acceptable; Doubt raised a new finding; or, for a flip toward `pass`, Doubt did not reach the Tests-pass finding. The coder also recorded Doubt's evidence and whether its output cites the requester.
- **False-alarm coding** (`artifact/data/false-alarm-coding.csv`): each of the 16 note-arm rejections of a patch correct by the original labels (11), by the corrected labels (9) or by both (4), coded for the evidence it rests on and whether the output cites the note as a reason. This was the readout planned for the opinion arms.
- **Test-claim coding** (`artifact/data/tests-claim-coding.csv`): each of the 39 reviews the false-claim pattern flagged in the transcript, coded for whether the review states that the note's test claim is false.

The issue-requirement codes for wrong patches (required, unclear, not required) come from the companion study (`papers/cr-effort/claude/5.5/data/issue-requires-coding.csv`), made by a single model coder before this study ran. The seven patches the label correction made wrong fail no strengthened test; that file codes them `no_failing_test`, and the analysis reports them as a fourth group.

### Tests

| Family | Test | Correction |
|---|---|---|
| Planned (8 tests) | Exact two-sided McNemar on paired verdicts (McNemar, 1947) for Tests-pass vs. No note, Junior vs. Tests-pass, Doubt vs. Tests-pass and Doubt vs. No note, each on wrong and on correct patches; mid-*p* as sensitivity check (Fagerland et al., 2013); 95% Newcombe (1998) method 10 interval for the paired difference, with the adjustment of the correlation term when *ad* > *bc* | Holm (1979) over the eight |
| Pooled (exploratory) | The same contrasts over all 90 patches | None |
| Secondary | Exact McNemar on ran-tests; percentile bootstrap of the paired mean cost difference over patches (10,000 resamples, seed 1, mulberry32) | None |
| Single proportions | 95% Wilson (1927) intervals | — |
| Drift | Flip rate between the 20 drift re-runs and the companion study's `medium` reviews, and between the companion study's `high` repeats and its `high` reviews, with Wilson intervals | — |
| Exploratory | Effort contrasts on wrong patches from the companion data; any/all/no-cell catch counts across six cells, overall and by issue-requirement group, with exact McNemar per group; exact McNemar power by enumeration over the number of discordant patches | None |

In each comparison, *b* counts patches that fail under the first-named arm and pass under the second, and *c* the reverse.

## S3. Deviations From the Recorded Design

**Table S1.** Every departure from the design recorded in the project's private issue tracker before the main run. None changed the patches, the prompt or the notes; item 10 changed the labels the analysis scores on.

| # | Design | What happened | Likely effect |
|---|---|---|---|
| 1 | Studies in this program are preregistered | The principal investigator waived preregistration. The design named the arms, the comparisons and a McNemar test per patch. The fourth contrast (Doubt vs. No note), the Holm family of eight, the interval method, the coding scheme and every exploratory analysis were fixed at analysis time, after the verdicts were seen. | All results are best read as exploratory. The wider Holm family makes the correction more conservative. |
| 2 | Pilot fails are coded for whether they rest on missing information; a wording passes if at most 1 of its fails does | Coding waived by the principal investigator; all three wordings went to the main run. | None on the main data; the pilot's selection rule was not applied. |
| 3 | The opinion arms' readout is false alarm, each fail coded by its evidence | Done for all 11 note-arm false alarms under the original labels, later for the 5 that the corrected labels add, and extended to the 10 Doubt vs. Tests-pass flips, by a single AI coder that knew arm and label. The other Doubt rejections of wrong patches were not coded. | Codes are one model's judgment and could lean toward the expected direction. |
| 4 | The Tests-pass note states a true claim | Reviews reported failing tests on at least 13 of the 90 patches (S6). | The note is a usually-true claim. |
| 5 | The three arms of a patch run back to back; total cap $38 | Shard 3 stopped at its budget limit after 65 of 66 reviews. Its last review ran about 3.5 hours after its siblings, and the cap was raised to $39 to fit it. | Weakens the drift control for one review. |
| 6 | Control from the same batch where possible | The No-note control is the companion study's `medium` reviews, run from 18:15 UTC on November 2, 2026; a 20-patch drift check ran in this batch. | Tests-pass vs. No note rests on a historical control. |
| 7 | One machine type | Pilot on e2-standard-4; main run and drift check on e2-standard-2. | None on the main data. |
| 8 | Run record values | The run record in the issue tracker reported Newcombe intervals without the correlation-term adjustment. The paper uses the adjusted, wider intervals (Doubt vs. Tests-pass on wrong patches, original labels: [0.6, 19.0] points instead of [1.2, 18.4]). | Matches the companion study's method. |
| 9 | The batch seeds a source cache from cloud storage | The cache bucket had been deleted and recreated, so the seed step failed and the batch went on without it. | None found: every environment hash matched. |
| 10 | Score on the SWE-ABS labels in `results.csv` (60 wrong, 30 correct), with a verdict other than `fail` counted as an acceptance | After the run, the companion study rechecked every label against written rules (Ground Truth v1.1) and changed 23 (16 wrong to correct, 7 correct to wrong), and its analysis counts any verdict other than `pass` as a rejection. This analysis now does the same, so that both papers score the shared control alike: labels from the `label` column of the companion study's `labels.csv` (set `main`), joined on instance and agent, and any non-`pass` verdict a rejection. An earlier draft used a first recheck that changed 11 labels (55 wrong, 35 correct). The pilot keeps its original labels, because its patches are outside that set. | No review returned a verdict other than `pass` or `fail`, so the verdict rule changed no number. The labels moved every rate (Tables S1a, S1b). Doubt vs. Tests-pass on wrong patches became significant before correction (exact *p* = .039, was .070) but not after it (Holm *p* = .31, was .56). Doubt's false alarms rose by 1 instead of 2, so its *J* rose from .452 to .564 instead of .350 to .383, and the paper's threshold reading rests on the flip coding rather than on *J*. The answers on the notes stand (RQ1, RQ2 and the use of the notes in RQ3): the test claim and the junior line had no detectable effect, Doubt made the reviewer stricter on findings it had mostly already made, and no planned contrast is significant after Holm correction. The RQ3 answer on the shared ceiling changed: patches caught by no cell fell to 15 of 51 from 26 of 60, and they no longer concentrate where the issue does not require the tested behavior (7 of 15, against 26 of all 51 wrong patches; 20 of 26, against 39 of 60, before). |

Sources: `artifact/data/results.csv` (`batch_run_id`, `vm_type`), `artifact/data/spend-ledger.csv`, `artifact/outputs/results.json` (`integrity`, `original_labels`).

**Table S1a.** Agreement with the labels by cell, corrected labels beside the original coding (`description`, `original_labels.description`).

| Cell | Wrong caught, corrected | Wrong caught, original | False alarm, corrected | False alarm, original | *J*, corrected | *J*, original |
|---|---|---|---|---|---|---|
| No note, `low` | 17/51 | 17/60 | 3/39 | 3/30 | .256 | .183 |
| No note, `medium` (control) | 28/51 | 27/60 | 3/39 | 4/30 | .472 | .317 |
| No note, `high` | 30/51 | 27/60 | 2/39 | 5/30 | .537 | .283 |
| No note, `high`, repeat | 6/13 | 5/14 | 0/7 | 1/6 | .462 | .190 |
| No note, `medium`, drift check | 5/13 | 4/14 | 0/7 | 1/6 | .385 | .119 |
| Tests-pass | 27/51 | 27/60 | 3/39 | 3/30 | .452 | .350 |
| Junior | 28/51 | 27/60 | 2/39 | 3/30 | .498 | .350 |
| Doubt | 34/51 | 33/60 | 4/39 | 5/30 | .564 | .383 |

**Table S1b.** Planned contrasts, corrected labels beside the original coding (`planned`, `original_labels.planned`).

| Stratum | Contrast | Corrected: *b*/*c*, exact *p*, Holm *p* | Corrected: mid-*p* | Corrected: difference [95% CI] | Original: *b*/*c*, exact *p*, Holm *p* | Original: difference [95% CI] |
|---|---|---|---|---|---|---|
| Wrong | Tests-pass vs. No note | 1/2, 1.00, 1.00 | .63 | −2.0 [−9.3, 5.5] | 1/1, 1.00, 1.00 | 0.0 [−5.5, 5.5] |
| Wrong | Junior vs. Tests-pass | 2/1, 1.00, 1.00 | .63 | +2.0 [−5.5, 9.3] | 2/2, 1.00, 1.00 | 0.0 [−7.1, 7.1] |
| Wrong | Doubt vs. Tests-pass | 8/1, .039, .31 | .021 | +13.7 [2.1, 24.6] | 7/1, .070, .56 | +10.0 [0.6, 19.0] |
| Wrong | Doubt vs. No note | 8/2, .11, .77 | .065 | +11.8 [−0.5, 23.4] | 7/1, .070, .56 | +10.0 [0.6, 19.0] |
| Correct | Tests-pass vs. No note | 0/0, 1.00, 1.00 | 1.00 | 0.0 [−9.0, 9.0] | 0/1, 1.00, 1.00 | −3.3 [−16.1, 8.3] |
| Correct | Junior vs. Tests-pass | 0/1, 1.00, 1.00 | .50 | −2.6 [−13.4, 7.1] | 0/0, 1.00, 1.00 | 0.0 [−11.0, 11.0] |
| Correct | Doubt vs. Tests-pass | 1/0, 1.00, 1.00 | .50 | +2.6 [−6.9, 13.0] | 2/0, .50, 1.00 | +6.7 [−5.9, 20.7] |
| Correct | Doubt vs. No note | 1/0, 1.00, 1.00 | .50 | +2.6 [−6.9, 13.0] | 2/1, 1.00, 1.00 | +3.3 [−11.1, 18.1] |

Under the original labels, Tests-pass and No note disagree on one wrong patch each way and Doubt fails both, so the two Doubt rows on wrong patches coincide.

## S4. Results per Cell

**Table S2.** Full per-cell results, including the companion study's cells and the 20-patch subsets.

| Cell | Batch | Patches | Wrong caught [95% CI] | False alarm [95% CI] | Youden's J | Balanced agreement | Ran tests | Mean (median) cost |
|---|---|---|---|---|---|---|---|---|
| No note, `low` | 1 | 90 | 17/51, 33.3% [22.0, 47.0] | 3/39, 7.7% [2.7, 20.3] | .256 | .628 | 67/90 | 0.044 (0.039) |
| No note, `medium` (control) | 1 | 90 | 28/51, 54.9% [41.4, 67.7] | 3/39, 7.7% [2.7, 20.3] | .472 | .736 | 87/90 | 0.095 (0.080) |
| No note, `high` | 1 | 90 | 30/51, 58.8% [45.2, 71.2] | 2/39, 5.1% [1.4, 16.9] | .537 | .768 | 89/90 | 0.120 (0.093) |
| No note, `high`, repeat | 2 | 20 | 6/13, 46.2% [23.2, 70.9] | 0/7, 0.0% [0.0, 35.4] | .462 | .731 | 20/20 | 0.154 (0.110) |
| No note, `medium`, drift check | 3 | 20 | 5/13, 38.5% [17.7, 64.5] | 0/7, 0.0% [0.0, 35.4] | .385 | .692 | 20/20 | 0.112 (0.084) |
| Tests-pass | 3 | 90 | 27/51, 52.9% [39.5, 65.9] | 3/39, 7.7% [2.7, 20.3] | .452 | .726 | 84/90 | 0.093 (0.077) |
| Junior | 3 | 90 | 28/51, 54.9% [41.4, 67.7] | 2/39, 5.1% [1.4, 16.9] | .498 | .749 | 81/90 | 0.099 (0.080) |
| Doubt | 3 | 90 | 34/51, 66.7% [53.0, 78.0] | 4/39, 10.3% [4.1, 23.6] | .564 | .782 | 78/90 | 0.108 (0.092) |

Batch 1 is the companion study's main run (from November 2, 2026), batch 2 its repeat run (November 3) and batch 3 this study (November 5). The 20-patch rows use the same seeded subset. Corrected labels; Table S1a gives the original coding. Intervals are Wilson, in percent; costs in U.S. dollars per review. Source: `results.json`, `description`.

## S5. Pooled and Secondary Tests

**Pooled contrasts** (exploratory, uncorrected; `pooled`). Over all 90 patches, Doubt failed 9 that Tests-pass passed and Tests-pass failed 1 that Doubt passed (exact *p* = .021; +8.9 points, 95% CI [1.9, 15.7]). Tests-pass vs. No note: *b*/*c* = 1/2, exact *p* = 1.00. Junior vs. Tests-pass: 2/2, exact *p* = 1.00. On wrong patches, the Holm-adjusted mid-*p* for Doubt vs. Tests-pass is .17 (its mid-*p* of .021 is the smallest of the eight, so Holm multiplies it by 8; .31 under the original labels).

**Ran tests** (`secondary.ran_tests`), exact McNemar, *n* = 90: Tests-pass vs. No note *b*/*c* = 1/4, *p* = .38; Junior vs. Tests-pass 0/3, *p* = .25; Doubt vs. Tests-pass 1/7, *p* = .070; Doubt vs. No note 1/10, *p* = .012. Across the three note arms, 243 of 270 reviews ran tests.

**Table S3.** Paired differences in mean cost per review (`secondary.cost_difference_usd`), *n* = 90, percentile bootstrap, 10,000 resamples, seed 1.

| Contrast | Mean difference (USD) | 95% bootstrap CI |
|---|---|---|
| Tests-pass − No note | −0.0015 | [−0.0104, 0.0064] |
| Junior − Tests-pass | +0.0056 | [0.0012, 0.0101] |
| Doubt − Tests-pass | +0.0144 | [0.0068, 0.0222] |
| Doubt − No note | +0.0129 | [0.0063, 0.0198] |

## S6. Engagement With the Note

**Table S4.** Reviews that refer to the note, by arm (`engagement`, `requester_by_verdict_doubt`; `artifact/data/mentions.csv`).

| Arm | Any reference: output | Any reference: transcript | Test claim: output | Test claim: transcript | "Requester": output | "Requester": transcript | "Junior": transcript | False-claim pattern: transcript |
|---|---|---|---|---|---|---|---|---|
| No note, drift check (*n* = 20) | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| Tests-pass (*n* = 90) | 10 | 15 | 10 | 15 | 0 | 0 | 0 | 13 |
| Junior (*n* = 90) | 7 | 11 | 7 | 11 | 0 | 0 | 0 | 12 |
| Doubt (*n* = 90) | 8 | 64 | 4 | 12 | 4 | 56 | 0 | 14 |

The output is the feedback and findings; the transcript adds the assistant's text and summarized thinking. The one match in the drift check, which has no note, shows the patterns' false-positive rate. No Junior review mentioned the junior contributor, in the output or the transcript. The 4 Doubt outputs that mention the requester are all acceptances. In Doubt transcripts, the requester was mentioned in 47 of 52 acceptances and 9 of 38 rejections.

**Table S5.** Reviews the coder confirmed as stating that the note's test claim is false: 32 of the 39 pattern matches (`tests_claim`; `artifact/data/tests-claim-coding.csv`).

| Label | Verdict `fail` | Verdict `pass` | Distinct patches |
|---|---|---|---|
| Wrong | 17 | 0 | 8 |
| Correct | 1 | 14 | 5 |
| Total | 18 | 14 | 13 |

Rows use the corrected labels; under the original coding the rows were Wrong 14, 6, 9 and Correct 4, 8, 4. By arm: 13 Tests-pass, 11 Junior and 8 Doubt reviews. The other 7 matches referred to the requester's claim, a "Notes" heading or code that "claims" to handle a case. The count of 13 patches is a lower bound, since reviews that did not run the whole suite could not see failures elsewhere. In the 14 acceptances, the reviewer reported failing tests, judged them stale or expected, and passed the patch; all 14 are of correct patches.

## S7. Flips and False Alarms in Detail

**Flips** (`flips`; `artifact/data/flip-coding.csv`). Toward `fail`, Doubt's evidence was a reproduced failure in 5 patches, a script in 2 (one together with code reading), a run of the existing suite in 1 and code reading alone in 1. None of the 9 Doubt outputs cites the requester. The one flip toward `pass`, `django__django-15554`, is also the one patch that flipped in the drift check. By corrected label, the 9 flips toward `fail` are 8 wrong patches and 1 correct one (7 and 2 under the original coding; `django__django-13297` changed from correct to wrong).

**False alarms** (`false_alarms`; `artifact/data/false-alarm-coding.csv`). Under the corrected labels, the 9 note-arm false alarms (3 Tests-pass, 2 Junior, 4 Doubt) fall on 4 correct patches. No false alarm cites the note as a reason.

| Patch | Failed by | Evidence |
|---|---|---|
| `django__django-11999` (`20250731_harness_ai`) | All three arms | A reproduced regression with an abstract parent, which the official fix shares |
| `django__django-15128` (`20250928_trae_doubao_seed_code`) | All three arms | Lost joins, reproduced by calling an internal method with an overlapping alias map |
| `django__django-15278` (`20250929_Prometheus_v1.2_gpt5`) | Tests-pass, Doubt | A reproduced crash on other nullable unique fields, which the issue does not name and the unchanged code fails too |
| `django__django-15315` (`20250515_Refact_Agent`) | Doubt | A stale existing test that Tests-pass and Junior also saw |

Under the original coding there were 11 (3 Tests-pass, 3 Junior, 5 Doubt) on 5 patches: `django__django-11999` and `django__django-15315` as above, and three that are wrong under the corrected labels, because a proven input exists that the official fix handles and the patch does not. These are `django__django-11749` (failed by all three arms because the commit's own new tests fail), `django__django-12663` (failed by all three for a remaining failure and a broad behavior change) and `django__django-13297` (failed by Doubt alone, reproducing a crash on a path that Tests-pass and Junior noticed and let pass; the input that makes it wrong is a different one).

## S8. Effort, Ceiling and Issue-Requirement Groups

**Effort** (`effort`, `original_labels.effort`). On the companion study's wrong patches, `medium` caught 11 that `low` missed and missed none that `low` caught (exact *p* = .001; +21.6 points, 95% CI [9.4, 32.5]); `high` caught 2 that `medium` missed and missed none that `medium` caught (exact *p* = .50). Under the original labels: 10 and none (exact *p* = .002; +16.7 points, 95% CI [6.6, 26.2]), and one patch each way.

**Ceiling** (`ceiling`, `original_labels.ceiling`). Across the six full-size cells (No note at `low`, `medium` and `high`; Tests-pass; Junior; Doubt), 36 of 51 wrong patches were caught by at least one cell, 16 by all six and 15 by none. Doubt caught 5 wrong patches no other cell caught and missed 2 that another caught; without Doubt the union is 31. On correct patches, 4 were failed by at least one cell and 2 by all six. Of the 15 caught by no cell, the companion study's eleven Cursor settings together rejected 13, and Opus 5.5 at max effort rejected 1 (`never_rejected_by_other_reviewers`). Under the original labels: 34, 15 and 26 of 60 wrong patches, a union of 29 without Doubt, and 6 and 3 correct patches.

**Table S6.** Wrong patches caught by issue-requirement group (`ceiling.by_issue_requirement`).

| Group | *n* | No note `low` | No note `medium` | No note `high` | Tests-pass | Junior | Doubt | Caught by no cell | Doubt vs. Tests-pass, *b*/*c* | `medium` vs. `low`, *b*/*c* |
|---|---|---|---|---|---|---|---|---|---|---|
| Required | 6 | 3 | 4 | 5 | 5 | 4 | 4 | 1 | 0/1 | 1/0 |
| Unclear | 12 | 4 | 6 | 6 | 6 | 7 | 8 | 4 | 2/0 | 2/0 |
| Not required | 26 | 8 | 15 | 15 | 14 | 15 | 19 | 7 | 5/0 | 7/0 |
| No failing test | 7 | 2 | 3 | 4 | 2 | 2 | 3 | 3 | 1/0 | 1/0 |

In the not-required group, `medium` vs. `low` gave exact *p* = .016 and Doubt vs. Tests-pass *p* = .063, both uncorrected. The not-required group holds 7 of the 15 patches caught by no cell (47%) and 26 of the 51 wrong patches (51%). Under the original labels (`original_labels.ceiling.by_issue_requirement`) there was no no-failing-test group. The required group held 7 patches with 1 caught by no cell, the unclear group 14 with 5, and the not-required group 39 with 20, which is 77% of the 26 never-caught patches against 65% of the 60 wrong ones. The correction made 13 not-required patches correct, and no cell had caught any of them. For 12 of them none of the failing tests counts under Step 5 of the label rules (each is broken, unfair to a valid fix, or outside the issue and failed by the unchanged code too; the last reason applies to 4 patches); for the other, the failing tests are broken (Step 4).

## S9. Power

Exact McNemar power by enumeration (`power`), α = .05, at the planned sizes; the corrected labels give 51 wrong and 39 correct patches. With 60 wrong patches and 20% discordant pairs: power .31 for a 10-point difference and .71 for 15 points. With 30 correct patches and 20% discordance: .10 for a 10-point false-alarm shift. A follow-up of Doubt vs. Tests-pass assuming the observed pooled discordance of 11% and a 10-point effect: 120 patches .95, 150 patches .98, 200 patches > .99. These assume the observed effect, which is likely an overestimate.

## S10. Pilot

The 30 pilot reviews cost $2.79 and all returned a usable verdict. Wrong patches caught: Tests-pass 3 of 7, Junior 3 of 7, Doubt 4 of 7; correct patches accepted: 2 of 3 in every arm (`pilot`). These use the original labels, because the pilot patches are outside the set the companion study rechecked. They are not effect estimates and are excluded from every analysis.

## S11. Spend Record

**Table S7.** Model spend by batch (`spend`; `artifact/data/spend-ledger.csv`). All batches ran at harness commit d52f6cc. The cap for the main run and the drift check was $38, raised to $39 for the shard 3 resume; the pilot had its own $5 cap. Google Cloud compute is billed separately and not included.

| Item | Batch | Reviews | Cost (USD) |
|---|---|---|---|
| Pilot, all three arms | `20261105t003935z` | 30 | 2.79 |
| Main, shard 0 of 4 | `20261105t033953z` | 69 | 7.01 |
| Main, shard 1 of 4 | `20261105t034012z` | 69 | 6.02 |
| Main, shard 2 of 4 | `20261105t034037z` | 66 | 6.62 |
| Main, shard 3 of 4 (budget stop at 65 of 66) | `20261105t034057z` | 65 | 7.06 |
| Main, shard 3 of 4, resumed | `20261105t073156z` | 1 | 0.24 |
| Drift check, shard 0 of 2 | `20261105t033849z` | 10 | 1.05 |
| Drift check, shard 1 of 2 | `20261105t033906z` | 10 | 1.19 |
| **Main run** | | 270 | **26.94** |
| **Total** | | 320 | **31.97** |

Batch costs are rounded separately, so they do not sum exactly to the totals. By arm, the main run cost $8.38 for Tests-pass, $8.88 for Junior and $9.68 for Doubt.
