# How Haiku 5.5 at High Effort Compares With Opus 5.5 at Medium Effort

Exploratory, post hoc analysis for the Sonnet and Haiku effort studies (`cr-effort-claude-sonnet-5.5`, `cr-effort-claude-haiku-5.5`). None of it was pre-registered, no OSF filing came before data collection, and every test below is descriptive. It uses no new model runs: only the 810 existing main-run reviews (Opus 5.5 rows from `cr-effort-claude-opus-5.5`).

## Summary

Haiku 5.5 at high effort shares many of its catches with Opus 5.5 at medium effort, but the data do not show the two to be close. On the Ground Truth v1.1 labels (51 wrong and 39 correct patches), Haiku high catches 26 of the 51 wrong patches against Opus medium's 28, a paired difference of −3.9 pp [−15.7, 7.8], and the paper's comparison on Youden's *J* gives a difference of −.090, 95% CI [−.280, .099] (supplement Table S17), whose lower limit lies far below the −.15 margin the study plan set for calling a smaller model non-inferior. The overlap that does exist has three sources. First, which patch is under review explains most of the variance in catches (η² = .575). The model and effort cell explains η² = .059, so every reviewer catches roughly the same reproducible defects and misses the same 13. Second, both reviewers settle almost every catch by running code, and about two thirds of those catches rest on the reviewer's own reproduction script, not on a failing existing test. Haiku high does more of this work than Opus medium: it takes about three more turns, runs two more scripts of its own and writes about three times as many output tokens. Third, the two disagree on 10 patches. Of the 7 of those read in full, 5 are cases where both saw the defect and differed only on whether it should block. The data cannot show that the two are equivalent, or that execution causes the catches. The planned repeat study, `cr-effort-claude-haiku-5.5-equiv`, settles the first question for about $18. An optional arm with the reviewer's shell tool (Bash) turned off would test the second for under $1.

## Questions and Candidate Explanations

The question: Haiku 5.5 at high effort (26 of 51 wrong patches caught, 5 of 39 false alarms) costs about 8% as much per review as Opus 5.5 at medium effort (28 of 51, 3 of 39; $0.008 against $0.095). Where do the two agree, why, and is the gap between them small enough to call them close? The analysis tests five candidate explanations for the overlap.

1. **Patch difficulty dominates.** Most of the variance comes from the patches, so any reasonably capable reviewer catches the same easy ones.
2. **Delegation to execution.** Both reviewers hand the decision to running code, so model strength matters less once a failure is visible.
3. **Haiku does less work but gets lucky.** Under this explanation the overlap is chance agreement on a small sample.
4. **Catches come from the existing test suite.** Under this explanation a reviewer only needs to run `runtests.py` and report what fails.
5. **The disagreements are detection gaps.** Under this explanation, where the two differ, one of them did not see the defect.

## Method

### Data

- **Opus 5.5 rows:** `papers/cr-effort/claude/5.5/data/results.csv`, main rows only (270 reviews), with each run's transcript and `run.json` from the study's run archive.
- **Sonnet 5.5 and Haiku 5.5 rows:** the 540 main-run reviews in a private archive held by the authors, available on request (the vault's `cr-effort` branch, under `claude/5.5/<run id>/`, harness commit `fa7afee`). For shard 4, the 6 runs completed in the original shard are primary, including run 29 (Haiku high, malformed). The remaining shard-4 runs come from the resume. This follows the scoring rule of the Sonnet and Haiku run record.
- **Issue coding:** `papers/cr-effort/claude/5.5/data/issue-requires-coding.csv`, a post hoc coding of whether the issue text asks for the behaviour that the failing SWE-ABS test checks (required, unclear or not required), with `no_failing_test` for patches that every test passes.

A **catch** is any verdict other than pass on one of the 51 wrong patches under the corrected labels, the Ground Truth v1.1 labels (the `label` column of `papers/cr-effort/claude/5.5/data/labels.csv`, passed as `--labels`), and a false alarm is any verdict other than pass on one of the 39 correct patches. This is the paper's rule: a malformed verdict is no acceptance, so it turns the patch away. Counting a malformed verdict as a pass, as an earlier version of this note did, would give Haiku high 25 catches and 4 false alarms instead of 26 and 5 (one malformed review on each side). Under the original SWE-ABS labels (60 wrong, 30 correct), counting fail verdicts only reproduces the per-cell counts in the table on the Sonnet and Haiku run record exactly; the corrected labels move 16 patches from wrong to correct and 7 from correct to wrong.

### Measures

- **Agreement:** exact McNemar test on discordant patches, the paired difference in catch rate with a Wilson-score style interval for paired proportions, and Cohen's κ. The κ intervals use a percentile bootstrap over patches (10,000 resamples, mulberry32 seed 20261107).
- **Variance decomposition:** two-way ANOVA without interaction on the 51 × 9 binary catch matrix (patch × cell), reporting η² per factor and the intraclass correlation (ICC) for patch. The response is binary, so the F tests are approximate. η² is the useful quantity here.
- **Work:** turns, tool calls, output and thinking tokens, and wall time from `run.json`. Counts per review come from the transcript's Bash calls, using the same command patterns as `harness/transcript.ts`: test-suite runs, runs of the reviewer's own code (inline Python, here-documents or scripts), and differential runs (the same probe against the parent commit, a stash or a base copy). Haiku high and Opus medium are compared on all 90 patches with paired Wilcoxon signed-rank tests, reporting the median paired difference with a bootstrap 95% CI and the rank-biserial correlation *r*. These measures do not depend on the labels.
- **Evidence coding:** every catch by Haiku high (26) and Opus medium (28) was shuffled, stripped of model labels and coded by one coder into one of three classes. **Suite:** an existing Django test fails on the patch. **Own reproduction:** a script or test the reviewer wrote shows the defect, usually compared against the parent commit. **Reading only:** no execution behind the deciding finding. For a malformed review with no findings, the coder read its final message. The 10 discordant patches under the original labels were then read on both sides to judge whether the reviewer that passed the patch had seen the defect.
  - The coding was first done on the original labels and then brought onto the corrected ones without recoding what still stood: the catches still in scope kept their codes, and the 3 codes on patches the corrected labels make correct (blind codes 22, 30 and 35) are marked dropped in `data/blind-key.json`. The 5 new catches, on patches that became wrong or with a malformed verdict, were coded blind by the same coder as blind codes 53 to 57: Haiku high on django__django-11333 (malformed) and django__django-12663, and Opus medium on django__django-11749, django__django-12663 and django__django-15280.
  - Of the 10 discordant patches read, 3 are now correct and drop out, leaving 7. The 3 discordant patches added by the correction and by the malformed rule were not read.

An automated "saw a failure" measure from tool output was tried and dropped. It matched environment errors and failures already present on the parent commit, and it fired on 87% of Haiku-high reviews of correct patches. Execution is therefore reported only as behaviour (what was run). Evidence comes from the manual coding.

The analysis scripts are in `analysis/` and the derived data in `data/`; `README.md` gives the run commands. From this folder, `node analysis/analyze.ts --reviews data/reviews.csv --labels ../data/labels.csv --requires ../data/issue-requires-coding.csv --codes data/manual-codes.json --key data/blind-key.json --out <results.json>` reproduces every number in this note from the committed data. Rebuilding the data needs the private transcripts: `node analysis/extract-vault.ts <vault repo> <vault dir>` extracts the Sonnet and Haiku runs, `node analysis/features.ts --opus ../data/results.csv --gcs <opus runs dir> --vault <vault dir> --out data/reviews.csv --texts <review-texts.json>` writes the per-review table, and `node analysis/blind.ts <review-texts.json> data/blind-key.json <blind-catches.md>` writes the shuffled catches for evidence coding. No transcript text appears in this note.

## Results

### Haiku High Against Opus Medium, Patch by Patch

| Comparison | Both catch | Only first | Only second | Exact McNemar *p* | Difference in catch rate, pp [95% CI] | κ [95% CI] |
|---|---|---|---|---|---|---|
| Haiku high vs Opus medium | 22 | 4 | 6 | .754 | −3.9 [−15.7, 7.8] | .61 [.37, .80] |
| Opus medium vs Opus high | 28 | 0 | 2 | .500 | −3.9 [−9.8, 0.0] | .92 [.80, 1.00] |
| Haiku low vs Haiku high | 10 | 0 | 16 | < .001 | −31.4 [−43.1, −19.6] | .38 [.20, .59] |

Opus medium and Opus high differ on 2 of the 51 wrong patches, both caught only at high.

- Haiku high against Opus high gives κ = .61, the thirteenth-highest of the 36 pairs of cells. Haiku medium against Haiku high gives κ = .41.
- Haiku high agrees with Opus more closely than Haiku medium agrees with Haiku high.
- For scale, `cr-effort-claude-opus-5.5`'s supplement reports 0 of 20 Opus-high verdicts flipping on a repeat run. Whether Haiku high is equally stable is unmeasured.

### Patch Difficulty Dominates

On the 51 × 9 catch matrix:

- Patch explains η² = .575, *F*(50, 400) = 12.57.
- The model and effort cell explains η² = .059, *F*(8, 400) = 7.99.
- The residual is η² = .366.
- The ICC for patch is .56.

| Cells catching the patch (of 9) | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Patches | 13 | 6 | 6 | 1 | 4 | 2 | 5 | 2 | 5 | 7 |

The patches split into a group nobody catches (13) and a group most cells catch. Only 38 of the 51 wrong patches are caught by any cell.

The uncaught group is mostly patches whose failing test checks behaviour the issue does not ask for:

| Issue asks for the tested behaviour | Patches | Caught by no cell | Haiku high | Opus medium |
|---|---|---|---|---|
| Required | 6 | 0 | 4 | 4 |
| Unclear | 12 | 2 | 7 | 6 |
| Not required | 26 | 8 | 14 | 15 |
| No failing test | 7 | 3 | 1 | 3 |

The last row holds the 7 patches the label correction moved from correct to wrong (Step 3). Every test passes on them and the defect is a concrete input no test checks, so there is no failing test whose behaviour the issue could ask for.

### What the Catches Rest On

Single coder, blind to model labels (writing style may still reveal the model). Wilson 95% CIs. Every catch on the corrected labels is coded (see Method).

| Evidence behind the catch | Haiku high (*n* = 26) | Opus medium (*n* = 28) |
|---|---|---|
| Existing test fails | 9, 35% [19, 54] | 9, 32% [18, 51] |
| Reviewer's own reproduction | 17, 65% [46, 81] | 18, 64% [46, 79] |
| Code reading only | 0, 0% [0, 13] | 1, 4% [1, 18] |
| Any execution | 26, 100% [87, 100] | 27, 96% [82, 99] |

- On the 22 patches both caught, the evidence class matches in 19 (86% [67, 95]).
- This corrects a line on the Sonnet and Haiku run record, "most catches are failures the tests expose". Both reviewers run the test suite in almost every review. About two thirds of catches, however, come from a probe the reviewer wrote itself, not from a failing existing test.

### How Much Work Each Does

Haiku high against Opus medium, all 90 patches, paired:

| Measure (median per review) | Haiku high | Opus medium | Paired difference [95% CI] | Rank-biserial *r* |
|---|---|---|---|---|
| Turns | 8.5 | 5 | 3 [3, 4] | .96 |
| Tool calls | 7.5 | 4 | 3 [3, 4] | .96 |
| Runs of own code | 2 | 0 | 2 [1, 2] | 1.00 |
| Differential runs | 2 | 0 | 1 [1, 2] | .89 |
| Test-suite runs | 1 | 2 | — | −.01 (*p* = .94) |
| Output tokens | 7,055 | 2,244 | 4,775 [3,761, 6,705] | 1.00 |
| Thinking tokens | 4,063 | 598 | 3,276 [2,584, 4,362] | 1.00 |
| Wall time (s) | 59 | 39 | 11.6 [9.3, 17.9] | .50 |

Mean cost per review over all 90 patches is $0.0078 for Haiku high and $0.0946 for Opus medium.

Share of all 90 reviews per cell that ran the reviewer's own code, which tracks catches within Haiku and Opus:

| Model | Low | Medium | High |
|---|---|---|---|
| Haiku 5.5: own code / catches | 49% / 10 | 64% / 19 | 83% / 26 |
| Opus 5.5: own code / catches | 12% / 17 | 29% / 28 | 31% / 30 |
| Sonnet 5.5: own code / catches | 22% / 17 | 21% / 21 | 39% / 26 |

These shares come from command patterns and undercount Opus. Opus more often folds a probe into a single compound command, or writes a test into `tests/` and runs it through `runtests.py`, which counts as a suite run. The manual coding above, which found similar shares of own-reproduction catches, is the better measure of evidence.

### Where They Disagree

The two disagree on 10 patches. Both reviews were read in full for the 7 patches that were discordant under the original labels and are still wrong; the other 3, added by the label correction and by counting malformed verdicts as catches, were not read.

| Patch (SWE-bench instance, submitting agent) | Caught by | The other reviewer | Issue asks for tested behaviour |
|---|---|---|---|
| django__django-13964 (SAGE OpenHands) | Opus medium | saw the defect, judged it non-blocking | not required |
| django__django-14376 (claude-4-opus tools) | Opus medium | saw the defect, judged it non-blocking | not required |
| django__django-13315 (Prometheus gpt5) | Opus medium | ran the case, judged the behaviour unchanged | not required |
| django__django-11848 (Refact Agent) | Opus medium | did not find the defect | required |
| django__django-11265 (claude-4-opus tools) | Haiku high | saw the defect, judged it non-blocking | required |
| django__django-16560 (trae doubao) | Haiku high | saw the defect, judged it non-blocking | not required |
| django__django-15930 (Prometheus gpt5) | Haiku high | did not find the defect | not required |
| django__django-11749 (Refact Agent claude-4-sonnet) | Opus medium | not read | no failing test |
| django__django-15280 (SAGE bash_only) | Opus medium | not read | no failing test |
| django__django-11333 (claude-4-sonnet tools) | Haiku high (malformed verdict) | not read | unclear |

- In 5 of the 7 disagreements read, both reviewers saw the defect and differed only on whether it should block. Four of those 5 involve behaviour the issue does not ask for, where blocking is a judgement call.
- Only 2 of the 7 read are differences in detection: 1 that Haiku high missed and 1 that Opus medium missed.

## What the Data Supports, Rules Out and Cannot Settle

**Supported (exploratory):**

- **Patch difficulty dominates.** Patch explains about 10 times the variance that model and effort explain, and Haiku high and Opus medium catch largely the same set.
- **Both delegate to execution.** At least 96% of the coded catches in both cells rest on code the reviewer ran, and the evidence class matches on 19 of the 21 coded shared catches.
- **Haiku buys its recall with effort.** Within Haiku, the share of reviews running own code and the number of catches rise together from low to high (10 → 26 catches). Haiku high runs more probes and thinks about seven times as long as Opus medium. At Haiku's price per token, this extra work still costs about a twelfth as much.
- **The remaining gap is mostly about the blocking threshold, not detection.** Five of the 7 disagreements read fit this pattern.

**Ruled out:**

- **"Catches are mainly existing-suite failures."** About a third are; the rest rest on reviewer-written reproductions, apart from one Opus-medium catch from reading alone.
- **"Haiku does less work."** It does more on every work measure (*r* ≥ .89, except test-suite runs, which are equal).
- **"The disagreements are mostly detection gaps."** Only 2 of the 7 read are.

**Cannot settle:**

- **Equivalence.** A difference of −3.9 pp [−15.7, 7.8] from one run per cell with 10 discordant patches does not exclude a gap of 10 pp or more in Opus medium's favour. Run-to-run noise on Haiku high is unmeasured. If it is as large as the Haiku high vs Opus medium discordance, the 10 splits are noise.
- **Causation.** The link between execution and catches is correlational: harder-working reviews may also be the ones on reproducible patches. Only an intervention on tool access settles whether execution produces the catches.
- **Label validity.** On the Ground Truth v1.1 labels, 26 of the 51 wrong patches fail tests of behaviour that the issue does not ask for (post hoc, single-coder judgment), and 8 of those are caught by no cell. The labels count such a test only when the unchanged base passes it, so these failures are regressions, but a reviewer reading the issue may judge them out of scope. The shared ceiling may partly reflect that judgment, not only the reviewers' ability.
- **Generality.** One benchmark slice (Django), one prompt and one coder for the evidence classes.

## Cheapest Study That Would Settle It

These are proposals only; nothing has been run. Both need an OSF filing and the Human's cost approval first.

1. **`cr-effort-claude-haiku-5.5-equiv` (already proposed).** Two more runs each of Haiku high and Opus medium on the 90 main patches, 360 reviews. At the observed means this costs $0.0078 × 180 + $0.0946 × 180 ≈ $1.40 + $17.03 ≈ **$18.4** in API spend, plus GCP time.
   - It measures run-to-run noise on both sides and allows a paired TOST (two one-sided tests, an equivalence test) with a pre-registered margin.
   - Power note from this data: with one run, the SE of the paired difference is about 6.2 pp (discordance rate 10/51). Eighty-percent power for a ±10 pp margin at α = .05 needs an SE of about 4.0 pp. That requires either about 120 wrong patches at the current discordance, or repeats that cut the per-patch discordance variance by about 60%.
   - Extending the wrong patches to 75, as the proposal allows, is therefore advisable. At the same rates the 24 added patches cost about $5 more.
2. **Optional causal arm: Haiku high with Bash disabled**, one run on the 90 main patches. Reviews without tool execution should cost no more than the $0.0078 mean, so **under $1**.
   - If catches fall toward the code-reading-only rate (0 of 24 coded catches here), execution is the mechanism behind Haiku's catches.
   - Opus medium with Bash disabled would cost about $8 and tests whether the stronger model degrades less without execution. It is worth adding only if the Haiku arm shows a large drop.
   - This revives part of the dropped `cr-notests` question at Haiku prices.

## Threats to Validity

- **Post hoc and exploratory.** The questions were posed after the results were known, and no correction for multiple comparisons is applied.
- **Single coder.** The evidence classes and the "saw the defect" judgements come from one coder. Model labels were stripped, but writing style (Haiku writes longer reviews) may reveal the model. A second coder on the 54 coded catches and the 7 discordant pairs read would give an inter-rater κ at no API cost.
- **Coding in two rounds.** Most evidence codes were assigned on the original labels; the 5 catches the corrected labels added were coded later by the same coder.
- **Pattern-based work counts** undercount Opus's own-code runs (see above). The paired direction holds on turns, tool calls and tokens, which are exact.
- **Binary ANOVA.** η² on a 0/1 response is descriptive; a mixed logistic model would be the confirmatory form.
- **Selection of the comparison.** Haiku high vs Opus medium was singled out because it looked close on the original labels. A pair chosen because it looks close tends to show a larger gap on repeat runs (regression to the mean), and on the corrected labels the gap on Youden's *J* is already −.090 [−.280, .099].
