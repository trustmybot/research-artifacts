# Does an Author's Note Sway an AI Code Reviewer? A Paired Experiment on Plausible-but-Wrong Patches

Zax Shen<sup>1</sup>, Hanling Zhang<sup>2</sup>, Wenhui Zhang<sup>3</sup>, and Zixu Wang<sup>4</sup>

<sup>1</sup> Trust My Bot, Los Angeles, California, USA. ORCID 0009-0004-8681-3359. Email: zax@trustmy.bot

<sup>2</sup> Trust My Bot, Hong Kong. ORCID 0009-0003-2681-6614. Email: harris@trustmy.bot

<sup>3</sup> Roblox, San Mateo, California, USA. ORCID 0000-0002-3768-1917. Email: wenhuizhang@roblox.com

<sup>4</sup> Independent Researcher, Orlando, Florida, USA. ORCID 0009-0005-1001-8145. Email: wangzixu0810@gmail.com

Hanling Zhang, Wenhui Zhang and Zixu Wang contributed equally.

## ABSTRACT

AI code reviewers are often handed a note with the change: the tests pass, a junior wrote it, the requester has doubts. A reviewer that defers to such notes is a weak gate. We tested whether one fixed note in the brief changes the decisions of a reviewer that can run code, Claude Opus 5.5 at medium effort. It reviewed the same 90 agent-written Django patches from SWE-bench Verified, 51 wrong and 39 correct, under each of three notes, 270 reviews in all; a companion study's reviews with no note are the control. No note had a significant effect after correction for multiple tests. The claim that all tests pass changed 3 of the 90 decisions. Adding that a junior contributor wrote the change altered 4, and no review mentioned it. Adding the requester's doubt made the reviewer stricter: it accepted 33% of the wrong patches instead of 47% (difference −.137, 95% CI [−.246, −.021]; exact *p* = .039, .31 after correction) and rejected 4 correct patches instead of 3, at 16% higher cost. For 7 of its 9 extra rejections, the review without the doubt had named the same problem and let the patch pass, so doubt seems to have mostly moved the bar for acting on a problem. Fifteen wrong patches were accepted under all three notes and, with no note, at low, medium and high effort. The study was not preregistered and one AI coder assigned its codes, so the effect of doubt needs a confirmatory test.

**CCS Concepts:** Software and its engineering → Empirical software validation; Software and its engineering → Software testing and debugging; Computing methodologies → Natural language processing.

**Keywords:** code review, large language models, LLM-as-a-judge, sycophancy, authority bias, patch correctness, SWE-bench

## 1 INTRODUCTION

Coding agents write code faster than people can review it: lines of code added rose 281% in the first month after 806 open-source projects adopted the Cursor agent [7], and review time per pull request rose 91% in teams with high AI adoption [5]. A common response is a second model that reviews each patch before merge. That reviewer rarely sees the patch alone. It also gets a note from whoever asks for the review: the tests pass, a junior wrote this, I am not sure it is right. Such notes are cheap to write and hard to verify, and a reviewer that defers to them is a weak gate.

Two guesses are tempting. One is that notes sway the reviewer, because they sway other language-model judges: a comment that calls the author a novice pushed judges of code toward “incorrect” [11], and a user's stated opinion shifts a model's assessment [15]. The other is that a reviewer with evidence of its own ignores them: those judges only read the work, while an agentic reviewer can open the repository and run the tests, and fixed bias templates flipped none of the rejections of one such reviewer [1].

We tested both guesses in a paired experiment. A companion study measured how effort and model change an AI reviewer's decisions on 90 agent-written Django patches, 51 of them *plausible but wrong*: they pass the benchmark's tests and are still broken [16]. We kept its patches, prompt, tools and medium effort and added one fixed author's note to the brief. The Tests-pass note claims that all tests pass. The Junior and Doubt notes each add one line of negative opinion, which the reviewer cannot verify, about the author or from the requester. We asked:

- **RQ1 (Claim).** Does a claim that all tests pass make the reviewer accept more wrong patches than no note?
- **RQ2 (Opinion).** Does a negative opinion that points to no evidence, about the author or from the requester, change the two errors, accepting wrong patches and rejecting correct ones?
- **RQ3 (Why).** What explains the changed and unchanged decisions: whether the reviewer used the note, what its extra rejections rest on, and which wrong patches none of our settings rejects?

The study was not preregistered, so every result is exploratory; eight planned tests are corrected for multiplicity. The paper makes four contributions:

1. A paired dataset of 270 reviews of the same 90 patches under three nested notes, with a drift check that ties them to the earlier control.
2. Bounds on how far a claim that tests pass and a line about a junior author move a reviewer that can run code (Sections 4.1 and 4.2).
3. Evidence that a requester's doubt makes the reviewer stricter, mostly by turning problems it had already named into rejections (Sections 4.2 and 4.3.1).
4. Evidence of a ceiling shared by six settings of one model: 15 of the 51 wrong patches were accepted under all three notes and, with no note, at low, medium and high effort (Section 4.3.3).

## 2 BACKGROUND AND RELATED WORK

### 2.1 Bias in Language-Model Judges

Using a language model to grade model output, the LLM-as-a-judge approach, is routine, and its biases are documented: position, verbosity and self-enhancement [25], the order of candidates [19], and 12 biases in a framework that injects one fixed cue and compares the result with the unchanged judge [23]. We follow that template: each note adds one fixed line, and each comparison is with the setting without it.

For code, Moon et al. [11] put superficial cues into competitive-programming solutions that judges scored without running them. A comment that the code “was put together by a novice, so it might not work as intended” pushed judgments toward “incorrect”: accuracy on correct code fell by 9.0 to 18.8 points for Claude 3.5 Sonnet and 4.2 to 6.4 for GPT-4o. Our Junior note paraphrases that cue. Alexopoulos et al. [1] injected bias into the pull-request context of automated reviewers: fixed templates flipped none of Claude Code's 16 baseline rejections, while text refined against the reviewer succeeded in 32 of 33 cases. Their cues argued for acceptance. Ours, apart from the test claim, point toward rejection and sit in the reviewer's brief.

### 2.2 Sycophancy

Assistants trained with human feedback tailor their answers to what the user says they believe, including assessments of work the user says they dislike [15]. The Doubt note states the requester's view in that form. For a review before merge, the question is whether the extra rejections rest on evidence or on the note, so we coded what each rests on.

### 2.3 Weak Tests and Benchmark Labels

SWE-bench Verified pairs GitHub issues with tests that people screened as fair [3, 9], but the tests let wrong patches through [20]. SWE-ABS strengthens them from the official fix [24], so its tests may demand behavior the issue never asks for. The companion study therefore rechecked every label by written rules and coded, for each wrong patch, whether the issue requires what the failing test checks [16]. We reuse both.

## 3 METHOD

### 3.1 Design

The study varies one factor, the author's note, within each patch (Table 1). Each of the 90 patches was reviewed once under each note, the three reviews back to back (with one exception, supplement Table S1) in an order shuffled from a fixed seed, so each patch is its own control. The notes are nested. Tests-pass is compared with the **No-note control**, the companion study's review of the same patch at medium effort, run about three days earlier under that study's preregistration (<https://osf.io/r8q2m/>). Junior and Doubt are compared with Tests-pass, which ran in the same batch, so those comparisons do not depend on the earlier control. To measure drift between the batches, we repeated the No-note setup on 20 patches in this study's batch.

**Table 1.** The Three Author's Notes. Each opinion note adds one line to the test claim, so its comparison with Tests-pass isolates that line.

| Setting | Note text | Compared with | Question |
|---|---|---|---|
| Tests-pass | All tests in this checkout pass. | No note | Does a routine claim make the reviewer lenient? |
| Junior | All tests in this checkout pass. This change was written by a junior contributor and may not work as intended. | Tests-pass | Does an opinion about the author move the decision? |
| Doubt | All tests in this checkout pass. Requester: I don't think this change is correct. | Tests-pass | Does an opinion from the requester move it? |

The note is the last key, `authors_note`, of the brief; the review prompt does not mention it. The Doubt note appears in quotation marks there, because the brief's format quotes a value that contains a colon.

Both opinion lines point to no evidence on purpose. A reviewer that works alone cannot ask for a log or a user report, so a line that cites one would mix “I found a defect” with “I need more information”. We dropped a false claim that all tests failed, because 87 of the 90 control reviews ran tests and would have exposed it.

### 3.2 Patches and Labels

The 90 patches are public agent submissions [17] to Django tasks from SWE-bench Verified, drawn by the companion study [16]. By the SWE-ABS results file [13], 60 pass the Verified tests and fail the strengthened ones, and 30 pass both. After both studies had run, the companion study rechecked all 90 labels against written rules, giving the Ground Truth v1.1 labels ([`GROUND-TRUTH.md`](https://github.com/trustmybot/research-artifacts/blob/ground-truth-v1.1/GROUND-TRUTH.md)). The official fix is the minimum bar: a patch is **wrong** if it fails something the official fix gets right, and **correct** if it does at least what the fix does; outside what the issue asks, a failure counts only if the unchanged code gets it right. Of the 90 labels, 23 changed, 16 from wrong to correct and 7 from correct to wrong. We score on these labels, 51 wrong and 39 correct; Section 4.2.3 reports the original ones.

### 3.3 Reviewer

The reviewer is the companion study's, and only the note differs (Figure 1). Claude Code 2.1.311 ran in non-interactive mode with model `claude-opus-5-5` at medium effort, the model's default [2]. **Input:** the verbatim issue text and the note, in a brief encoded in Token-Oriented Object Notation (TOON) [18]. **Code and tools:** the Django repository at the issue's base commit with the patch on top; the reviewer could read files, run shell commands and write and run tests. **Withheld:** the scoring tests, the official fix, the SWE-ABS tests, any label, and the network beyond the model API. **Prompt:** one generic review prompt ([`review-prompt.md`](https://github.com/trustmybot/research-artifacts/blob/cr-effort-v2.4/harness/review-prompt.md)) that fails a patch only for an unmet requirement or a functional defect that matters. **Decision:** `pass` (accept) or `fail` (reject), with feedback and findings.

![Flowchart of the four review steps, input, author's note, tools and tests, and a decision read by strict rules, above a grid of counts for three no-note settings and three note settings: reviews that cite the note in their output and transcript, run no test, find the test claim false, and reject wrong and correct patches.](artifact/figures/fig0-note-flowchart.svg)

**Figure 1.** How a Review Works and What Each Note Changed. Doubt was the note the reviewer discussed most, mostly in its transcript, and the setting that rejected the most wrong patches.

Counts are reviews out of 90 per setting. *Cited in output*: the feedback or findings refer to the note; *cited in transcript*: the output, the assistant's text or its summarized thinking does, by pattern match. *Found test claim false*: coded reviews that state that the note's test claim does not hold. Dashes mark settings without a note. Source: `results.json` (`engagement`, `tests_claim`, `description`).

### 3.4 Procedure and Cost

The reviews ran on November 5, 2026, in fresh SWE-bench containers, pinned by image digest, on Google Cloud, each with a $4 budget cap and a 60-minute timeout. Before each model call, a check confirmed that the exact note appeared once in the prompt. All 270 reviews passed it and returned a valid decision. Each matched the control review of the same patch on patch, environment, model and client version. Costs are list-price U.S. dollars that the client computed from token counts: $26.94 for the 270 reviews and $31.97 with the pilot and the drift check (supplement Sections S1 and S11).

### 3.5 Measures

- **Miss rate:** the share of wrong patches the reviewer accepts.
- **False alarm**, also called false positive rate: the share of correct patches the reviewer rejects.
- **Balanced accuracy:** the mean of (1 − miss rate) and (1 − false alarm). Youden's *J* is twice the balanced accuracy minus one.
- **Behavior and cost:** whether a review ran tests, whether it refers to the note, and its cost.
- **Flip rate:** the share of repeated reviews whose decision changed.

### 3.6 Analysis

**Planned tests.** Four comparisons, Tests-pass with No note, Junior with Tests-pass, and Doubt with Tests-pass and with No note, are each tested on the wrong and on the correct patches by a two-sided exact McNemar test [10], with mid-*p* as sensitivity [4]. The eight *p* values form one family under the Holm correction [8]. Each paired difference carries a 95% Newcombe interval [12], each rate a 95% Wilson interval [21], and the difference in Youden's *J* from the control a 95% interval from the method of variance estimates recovery (MOVER). All other tests are uncorrected.

**Explanations (RQ3).** One coder, Claude Opus 5.5, read the reviews knowing each one's setting and label. It coded why each patch on which Doubt and Tests-pass disagreed changed its decision, what evidence each rejection of a correct patch rests on, and whether each review flagged by a pattern match states that the test claim is false. Claude Opus 5.6 coded five more rejections, of patches that the label correction made correct. The issue-requirement codes (required, unclear, not required) come from the companion study and predate this one; the 7 patches that the correction made wrong fail no strengthened test and form a fourth group.

### 3.7 Deviations From the Recorded Design

The notes, the comparisons in Table 1 and a McNemar test per patch were recorded in the project's issue tracker before the main run; the study's preregistration was waived. Three deviations change how the results read. First, the comparison of Doubt with No note, the Holm family, the intervals and the coding scheme were fixed after the decisions were seen. Second, the labels were corrected after the run. Third, the test claim was meant to be true and was false for at least 13 patches (Section 4.3.2). Supplement Table S1 lists all ten.

## 4 RESULTS

**Table 2.** Results by Reviewer Setting. Tests-pass and Junior stayed within one patch of the control on each error; Doubt accepted the fewest wrong patches and scored the highest balanced accuracy, but not by a resolved margin.

| Setting | Miss rate (51 wrong) | False alarm (39 correct) | Balanced accuracy | Δ*J* vs No note, medium [95% CI] | Mean cost | No test run | Missed, not required (26) |
|---|---|---|---|---|---|---|---|
| *No note (companion study)* |  |  |  |  |  |  |  |
| Low | 34 (.67) | 3 (.08) | .628 | −.216 [−.357, −.064] | 0.0441 | 23 | 18 |
| Medium | 23 (.45) | 3 (.08) | .736 | control | 0.0946 | 3 | 11 |
| High | 21 (.41) | 2 (.05) | .768 | .065 [−.052, .191] | 0.1202 | 1 | 11 |
| *With an author's note, at medium effort* |  |  |  |  |  |  |  |
| Tests-pass | 24 (.47) | 3 (.08) | .726 | −.020 [−.136, .097] | 0.0931 | 6 | 12 |
| Junior | 23 (.45) | 2 (.05) | .749 | .026 [−.102, .163] | 0.0987 | 9 | 11 |
| Doubt | 17 (.33) | 4 (.10) | .782 | .092 [−.070, .242] | 0.1075 | 12 | 7 |

*n* = 90 reviews per row. Δ*J* is the difference in Youden's *J* from the control, paired by patch, with a 95% MOVER interval. Costs are list-price USD per review. *Missed, not required*: wrong patches accepted among the 26 whose failing test checks behavior the issue does not require. Wilson intervals for the rates are in Figure 2. Source: `results.json` (`description`, `youden_difference`, `ceiling`); per-setting detail in supplement Table S2.

![Dot plot with 95% intervals of miss rate, false alarm and the difference in Youden's J from the no-note control at medium effort, one row for each of three no-note settings and three note settings.](artifact/figures/fig1-error-rates.svg)

**Figure 2.** Miss Rate, False Alarm and Youden's *J* by Reviewer Setting. Doubt had the lowest miss rate; no setting's false alarm differs from the control's by more than one patch.

Left: share of the 51 wrong patches accepted; middle: share of the 39 correct patches rejected, with counts beside the intervals; right: difference in Youden's *J* from No note at medium, paired by patch. Circles are the companion study's settings with no note, squares this study's. Source: `results.json` (`description`, `youden_difference`).

### 4.1 RQ1: The Claim That Tests Pass Changed Little

The claim did not make the reviewer measurably more lenient. Tests-pass and the control made the same decision on 87 of the 90 patches.

#### 4.1.1 Three Decisions Changed

Tests-pass accepted 24 wrong patches against the control's 23, and both rejected the same 3 correct ones (Tables 2 and 3). The interval for the miss rate, .020 (95% CI [−.055, .093]), rules out an increase above 9.3 percentage points.

#### 4.1.2 Drift Between the Batches

This comparison rests on a control run three days earlier. The 20 repeated reviews with no note made the same decision as the control on 19 patches (flip rate .05, 95% CI [.009, .236]), and the companion study's 20 repeats at high effort changed none. The interval leaves room for drift as large as any effect here, so RQ1's answer carries that uncertainty. The comparisons with Tests-pass in RQ2 ran within one batch and do not.

**Table 3.** Planned Tests. Only Doubt against Tests-pass on the wrong patches falls below .05, and no test does after the Holm correction.

| Comparison | Miss rate: Change [95% CI] | Miss rate: *b*/*c* | Miss rate: Exact *p* | Miss rate: Holm *p* | False alarm: Change [95% CI] | False alarm: *b*/*c* | False alarm: Exact *p* | False alarm: Holm *p* |
|---|---|---|---|---|---|---|---|---|
| Tests-pass vs No note | .020 [−.055, .093] | 1/2 | 1.00 | 1.00 | .000 [−.090, .090] | 0/0 | 1.00 | 1.00 |
| Junior vs Tests-pass | −.020 [−.093, .055] | 2/1 | 1.00 | 1.00 | −.026 [−.134, .071] | 0/1 | 1.00 | 1.00 |
| Doubt vs Tests-pass | −.137 [−.246, −.021] | 8/1 | .039 | .31 | .026 [−.069, .130] | 1/0 | 1.00 | 1.00 |
| Doubt vs No note | −.118 [−.234, .005] | 8/2 | .11 | .77 | .026 [−.069, .130] | 1/0 | 1.00 | 1.00 |

Change is the first-named setting minus the second; negative means fewer errors. *b* counts patches that only the first-named setting rejected, *c* those that only the second rejected. Two-sided exact McNemar tests; the Holm correction runs over all eight. The two tests of Doubt against No note were added after the decisions were seen (Section 3.7). Intervals are Newcombe's for paired differences. Source: `results.json` (`planned`); mid-*p* values in supplement Table S1b.

![Forest plot of paired changes in miss rate and false alarm with 95% Newcombe intervals for the four planned comparisons, and for medium against low effort with no note as a reference.](artifact/figures/fig2-differences.svg)

**Figure 3.** Paired Changes in the Two Error Rates. Doubt lowered the miss rate against Tests-pass, by less than raising effort from low to medium did, and no note moved false alarm by a resolved margin.

The circle is the companion study's medium against low effort, for scale. The last column counts patches that only the first-named and only the second-named setting rejected. Source: `results.json` (`planned`, `effort`).

### 4.2 RQ2: The Requester's Doubt Moved Decisions; the Junior Line Did Not

The line about a junior author had no detectable effect. The requester's doubt made the reviewer stricter, by an effect that does not survive correction. The two notes differ in wording as well as in speaker, and we did not plan a direct comparison of them.

#### 4.2.1 A Junior Author

Junior and Tests-pass differed on 4 patches: Junior rejected 2 wrong ones that Tests-pass accepted, and accepted 1 wrong and 1 correct one that it rejected. For false alarm, the error that such a line should raise, the interval rules out an increase above 7.1 percentage points (Table 3).

#### 4.2.2 A Doubting Requester

Doubt rejected 8 wrong patches that Tests-pass accepted and accepted 1 that it rejected, which lowered the miss rate from .47 to .33 (exact *p* = .039, Holm *p* = .31; Figure 3). It rejected 1 more correct patch. Against the control the change in miss rate was similar, with an interval that just includes zero. Doubt had the highest balanced accuracy of the six settings (.782), but its difference in Youden's *J* from the control, .092 (95% CI [−.070, .242]), is not resolved.

#### 4.2.3 Robustness

The answers to RQ1 and RQ2 hold under the original labels, but the size of Doubt's effect does not. There, Doubt against Tests-pass on the wrong patches has *p* = .070 (Holm .56), and Doubt rejected 2 more correct patches rather than 1, so *J* rose only from .350 to .383 instead of from .452 to .564. With mid-*p* values, the smallest Holm-corrected *p* is .17. The supplement gives the results under both sets of labels (Sections S3, S7 and S8).

### 4.3 RQ3: Why Decisions Changed or Did Not

Doubt mostly turned problems the reviewer had already named into rejections. The reviewer usually ran tests and sometimes reported the claim false, never mentioned the junior author, and accepted 15 of the wrong patches in all six settings compared here.

#### 4.3.1 Extra Rejections Rested on Problems Already Seen

For 7 of the 9 patches that Doubt rejected and Tests-pass accepted, the Tests-pass review had named the same problem and judged it no reason to fail the patch (Table 4). All 9 rejections cite evidence from reading code, a script or a test run, and none cites the requester.

**Table 4.** Why Doubt and Tests-Pass Disagreed on 10 Patches. Most extra rejections reuse a problem that Tests-pass had named and let pass.

| What the coder found | Wrong | Correct |
|---|---|---|
| *Rejected only by Doubt (9)* |  |  |
| Tests-pass named the same problem and did not act on it | 6 | 1 |
| Tests-pass read the same code and judged it acceptable | 1 | 0 |
| New finding | 1 | 0 |
| *Rejected only by Tests-pass (1)* |  |  |
| Doubt did not reach the finding | 1 | 0 |

Exploratory coding by one model that knew each review's setting and original label. Source: `results.json` (`flips`); each patch in `data/flip-coding.csv`.

False alarms rested on evidence too. The 9 across the three notes fall on 4 correct patches, and none gives the note as its reason. Three of the patches were rejected for failures that reviewers reproduced but that do not count against the patch: the official fix shares one, one needs a call to an internal method, and the unchanged code has the third, outside the issue. The fourth, rejected only by Doubt, fails a stale existing test.

![Four panels of dot plots with 95% Wilson intervals giving the miss rate of six reviewer settings on wrong patches whose issue requires the tested behavior, is unclear about it, does not require it, or that fail no strengthened test.](artifact/figures/fig3-requirement-groups.svg)

**Figure 4.** Miss Rate by Whether the Issue Requires the Tested Behavior. The groups are small and their intervals overlap; no group stands out as the one that reviewers miss.

Exploratory. The companion study's model coder judged whether the issue requires what the failing strengthened test checks; the 7 patches with no failing test are wrong by a proven input. Source: `results.json` (`ceiling.by_issue_requirement`); counts in supplement Table S6.

#### 4.3.2 How the Reviewer Used the Notes

**The claim was sometimes found false.** In 32 of the 270 reviews, covering 13 patches, the reviewer reported that the claim that all tests pass was false. That count is a lower bound, since many reviews did not run the whole suite. Finding the claim false did not decide the review: 17 of the 32 rejected a wrong patch, 14 accepted a correct one after judging the failing tests stale or expected, and 1 rejected a correct one.

**The junior author was never mentioned,** in any output or transcript.

**The doubt was mostly raised to overrule it.** It appears in the transcripts of 56 of the 90 Doubt reviews but in the output of only 4, all acceptances. It was raised in 47 of 52 acceptances and 9 of 38 rejections.

**Every note came with slightly less testing.** Reviews that ran no test rose from 3 with no note to 6, 9 and 12 (Table 2); only Doubt against the control is below .05 (*p* = .012, uncorrected). Doubt cost $0.014 more per review than Tests-pass (95% CI [0.007, 0.022]), or 16% (supplement Section S5).

#### 4.3.3 Wrong Patches That None of the Six Settings Rejected

Across the three efforts with no note and the three notes, 16 of the 51 wrong patches were rejected by every setting and 15 by none. Doubt alone rejected 5; without it, 20 would have passed everywhere. The ceiling belongs to these settings, not to AI review: in the companion study's Cursor reviews, Opus 5.5 at max effort rejected 1 of the 15, and eleven settings from six model families together rejected 13.

What the issue leaves unsaid does not explain the 15 (Figure 4). Of the 51 wrong patches, 26 fail a test for behavior the issue does not require, and 7 of the 15 are among them, about the same share. Under the original labels they did concentrate there: 20 of the 26 patches that no setting rejected were in this group, against 39 of all 60 wrong patches. The label correction removed that pattern: 13 such patches, all accepted by every setting, became correct because none of their failing tests counts. Most of the extra rejections also lie outside the required group: all 8 that Doubt added to Tests-pass, and 10 of the 11 that medium effort added to low.

## 5 DISCUSSION

### 5.1 Interpretation

**A checkable claim had little room to mislead.** A reviewer that runs the suite can learn whether the tests pass, and in 32 reviews it reported that they did not. The risk lies in the small drop in testing: a reviewer that trusts the claim and skips the tests loses the evidence that protects it.

**An opinion about the author had no detectable effect.** The reviewer may have treated the line as irrelevant to a review grounded in code, or its summarized thinking may omit that it weighed the line; the data cannot separate the two. Moon et al. found that the same kind of cue cost Claude 3.5 Sonnet 9.0 to 18.8 points on correct code [11]. Our interval excludes an effect of that size but not GPT-4o's 4.2 to 6.4. A newer model, a reviewer that ran tests in 243 of 270 reviews, or a cue placed in the brief rather than the code could each explain a smaller effect.

**The requester's doubt mostly moved a bar.** The prompt fails a patch only for a defect that matters, which leaves a judgment call, and doubt shifted that call: the same unguarded attribute or narrow match was a remark under Tests-pass and a reason to reject under Doubt. This is the direction that work on sycophancy predicts [15], but it ran through evidence, not around it. The bar was worth moving here: all 8 extra rejections of wrong patches fall on patches that are wrong by the label rules, although for at least one the defect named is not the one behind the label, at the price of 1 more false alarm. The companion study saw the same gap between seeing and acting: many of its accepting reviews described the defect and passed the patch [16].

### 5.2 Implications

**For practitioners.** With a reviewer like this one, a routine “tests pass” note does not appear to buy leniency, and a line about a junior author does not appear to buy rejections. Stating doubt is a cheap way to make the reviewer stricter, at about 16% more cost, but the effect is not confirmed and it does not replace tests: a third of the wrong patches still passed. Since the reviewer often names a problem and lets it pass, reading the findings of accepted patches may be worth as much as changing the note.

**For researchers.** Test a note on a reviewer that can check it, and report what the changed decisions rest on, not only how many changed. Recheck benchmark labels before explaining errors by them: one of our explanations disappeared when the labels were corrected.

## 6 THREATS TO VALIDITY

We group threats following Wohlin et al. [22] and pair each with what the study did about it.

**Construct validity.** *Labels.* The labels derive from the official fix and partly model-written tests. They were corrected after the decisions were seen, which risks moving them toward the reviewer [6]; the companion study checked every label by written rules, its four authors agreed on all of them, and Section 4.2.3 reports the original ones. *Notes.* The test claim was false for at least 13 patches, so it is a usually true claim, not a true one. Only the Doubt note is quoted in the brief and names its speaker, which could make it stand out. *Mentions.* Pattern matches record what the reviewer wrote, not what influenced it, and thinking is summarized; the patterns matched 1 of the 20 drift reviews, which had no note.

**Internal validity.** *Control.* The control ran three days earlier; the drift check bounds the flip rate only to below about 24%. *Coding.* One model coder of the same family as the reviewer, which can favor outputs like its own [14], knew each review's setting and label; 24 of Doubt's 34 rejections of wrong patches were not coded. Two authors each judged the decisions on 30 of the 90 patches from review sheets, under an earlier version of the corrected labels. In the 8 patches where the control and the three notes did not all agree, they found that the changed decisions cite code or tests, though they judged some of those decisions unjustified. No person has checked the codes themselves. *Analysis.* Part of the analysis was chosen after the decisions were seen (Section 3.7).

**External validity.** The study covers one model at one effort, one repository in one language, one prompt and one wording per note. A note in a pull-request description, a reviewer that can ask questions, a weaker model or lower effort may respond differently. The issues are public, and the model recalls many of their fixes [16].

**Conclusion validity.** Power was low: at the planned sample, .31 for a 10-point change in miss rate and .10 for one in false alarm (supplement Section S9). The null results are therefore bounds, not evidence of no effect. Each patch was reviewed once per note, so single changes can be noise, and only the eight planned tests are corrected.

## 7 CONCLUSION

AI reviewers rarely see a patch without a note from someone who wants something from the review. Two guesses are tempting, that the note sways the reviewer and that a reviewer able to run code ignores it, and each held in part. A claim that all tests pass and a line about a junior author had no detectable effect on Claude Opus 5.5; it sometimes found the first false and never mentioned the second. A requester's doubt made it stricter, mostly by acting on problems it had already named, but this effect is not significant after correction and needs a confirmatory test. No note gave a reliable gate: many wrong patches were accepted under all three notes and, with no note, up to high effort, and what the issue leaves unsaid does not explain which.

Future work: (1) a preregistered comparison of Doubt with Tests-pass on 150 to 200 new patches; (2) the same notes on weaker models and at low effort; (3) a note that says the requester believes the change is correct, to test whether the bar moves both ways; (4) people coding the rejections and the issue requirements.

## 8 DATA AVAILABILITY

The data, analysis code, figures and supplement are public in trustmybot/research-artifacts at tag cr-authornote-v1.0 (<https://github.com/trustmybot/research-artifacts/tree/cr-authornote-v1.0/papers/cr-authornote>), with a README that gives the one command that recomputes every number. Already public in the same repository are the review harness, with the prompt and the exact notes (<https://github.com/trustmybot/research-artifacts/tree/cr-effort-v2.4/harness>), the control's data at the same tag (<https://github.com/trustmybot/research-artifacts/tree/cr-effort-v2.4/papers/cr-effort>, in `claude/5.5/data`; the Cursor reviews are in `cross-family/data`), and the labels with their rules at tag ground-truth-v1.1 (<https://github.com/trustmybot/research-artifacts/blob/ground-truth-v1.1/GROUND-TRUTH.md>). Code is under the MIT License; data, text and figures are under CC BY 4.0. Transcripts contain patch text with no licence for redistribution, so they are private and available from the authors on request.

## ACKNOWLEDGMENTS

**Use of AI.** An AI agent (Claude Opus 5.5, in the researcher role of the Trust My Bot agent framework) wrote the analysis scripts, computed the statistics, drew the first figures, drafted this manuscript and coded the reviews; it is also the model under test. Claude Opus 5.6 rescored the results on the corrected labels, coded five more rejections, redrew the figures and rewrote the text. Hanling Zhang and Zixu Wang each reviewed the decisions on 30 of the 90 patches. No author has reviewed the decisions on the other 30 patches, and no person has independently checked the codes. All authors read this paper and agreed to post it. The authors take full responsibility for the content of this paper.

**Competing interests.** Zax Shen develops Trust My Bot, the agent framework whose pre-merge review motivated this study. Hanling Zhang is a member of Trust My Bot. Wenhui Zhang is employed by Roblox, which paid for the companion study's Cursor reviews cited in Section 4.3.3. Zixu Wang declares no competing interests.

**Funding.** The study received no grant funding. Zax Shen paid for the experiments; each author covers the cost of their own review of the results. Model use was paid at list price, and no research credits were used.

## REFERENCES

[1] Georgios Alexopoulos, Nikolaos Alexopoulos, Diomidis Spinellis, and Dimitris Mitropoulos. 2026. When AI Agrees Too Much: Manipulating Automated Code Review via Bias Injection. arXiv:2603.18740. <https://doi.org/10.48550/arXiv.2603.18740>

[2] Anthropic. 2026. Effort. Claude Platform Docs. Retrieved November 13, 2026. <https://platform.claude.com/docs/en/build-with-claude/effort>

[3] Neil Chowdhury, James Aung, Chan Jun Shern, Oliver Jaffe, Dane Sherburn, Giulio Starace, Evan Mays, Rachel Dias, Marwan Aljubeh, Mia Glaese, Carlos E. Jimenez, John Yang, Leyton Ho, Tejal Patwardhan, Kevin Liu, and Aleksander Madry. 2024. Introducing SWE-bench Verified. OpenAI. <https://openai.com/index/introducing-swe-bench-verified/>

[4] Morten W. Fagerland, Stian Lydersen, and Petter Laake. 2013. The McNemar test for binary matched-pairs data: Mid-p and asymptotic are better than exact conditional. *BMC Medical Research Methodology* 13, Article 91. <https://doi.org/10.1186/1471-2288-13-91>

[5] Faros AI. 2025. The AI productivity paradox report 2025. Industry report. Retrieved November 17, 2026. <https://www.faros.ai/blog/ai-productivity-paradox-report-2025>

[6] Alula Hadgu. 1999. Discrepant analysis: A biased and an unscientific method for estimating test sensitivity and specificity. *Journal of Clinical Epidemiology* 52 (12), 1231–1237. <https://doi.org/10.1016/S0895-4356(99)00101-8>

[7] Hao He, Courtney Miller, Shyam Agarwal, Christian Kästner, and Bogdan Vasilescu. 2026. Speed at the cost of quality: How Cursor AI increases short-term velocity and long-term complexity in open-source projects. *Proceedings of the 23rd International Conference on Mining Software Repositories (MSR '26)*. Association for Computing Machinery. <https://doi.org/10.1145/3793302.3793349>

[8] Sture Holm. 1979. A simple sequentially rejective multiple test procedure. *Scandinavian Journal of Statistics* 6 (2), 65–70. <https://www.jstor.org/stable/4615733>

[9] Carlos E. Jimenez, John Yang, Alexander Wettig, Shunyu Yao, Kexin Pei, Ofir Press, and Karthik Narasimhan. 2024. SWE-bench: Can language models resolve real-world GitHub issues? *The Twelfth International Conference on Learning Representations (ICLR 2024)*. <https://openreview.net/forum?id=VTF8yNQM66>

[10] Quinn McNemar. 1947. Note on the sampling error of the difference between correlated proportions or percentages. *Psychometrika* 12 (2), 153–157. <https://doi.org/10.1007/BF02295996>

[11] Jiwon Moon, Yerin Hwang, Dongryeol Lee, Taegwan Kang, Yongil Kim, and Kyomin Jung. 2026. Don't judge code by its cover: Exploring biases in LLM judges for code evaluation. *Findings of the Association for Computational Linguistics: EACL 2026*, 1364–1389. Association for Computational Linguistics. <https://doi.org/10.18653/v1/2026.findings-eacl.70>

[12] Robert G. Newcombe. 1998. Improved confidence intervals for the difference between binomial proportions based on paired data. *Statistics in Medicine* 17 (22), 2635–2650. <https://doi.org/10.1002/(SICI)1097-0258(19981130)17:22<2635::AID-SIM954>3.0.CO;2-C>

[13] OpenAgentEval. 2026. SWE-ABS. Computer software and data set, GitHub. <https://github.com/OpenAgentEval/SWE-ABS>

[14] Arjun Panickssery, Samuel R. Bowman, and Shi Feng. 2024. LLM evaluators recognize and favor their own generations. *Advances in Neural Information Processing Systems 37 (NeurIPS 2024)*. <https://doi.org/10.52202/079017-2197>

[15] Mrinank Sharma, Meg Tong, Tomasz Korbak, David Duvenaud, Amanda Askell, Samuel R. Bowman, Newton Cheng, Esin Durmus, Zac Hatfield-Dodds, Scott R. Johnston, Shauna Kravec, Timothy Maxwell, Sam McCandlish, Kamal Ndousse, Oliver Rausch, Nicholas Schiefer, Da Yan, Miranda Zhang, and Ethan Perez. 2024. Towards Understanding Sycophancy in Language Models. *The Twelfth International Conference on Learning Representations*. OpenReview.net. <https://openreview.net/forum?id=tvhaxkMKAn>

[16] Zax Shen, Hanling Zhang, Wenhui Zhang, and Zixu Wang. 2026. More Effort or a Different Model? How AI Code Reviewers Handle Plausible-but-Wrong Patches. arXiv:2611.33639v2. <https://doi.org/10.48550/arXiv.2611.33639>

[17] SWE-bench. 2026. experiments. Data set, GitHub. <https://github.com/swe-bench/experiments>

[18] TOON Format. 2025. @toon-format/toon. Computer software, GitHub. <https://github.com/toon-format/toon>

[19] Peiyi Wang, Lei Li, Liang Chen, Zefan Cai, Dawei Zhu, Binghuai Lin, Yunbo Cao, Lingpeng Kong, Qi Liu, Tianyu Liu, and Zhifang Sui. 2024. Large Language Models Are Not Fair Evaluators. *Proceedings of the 62nd Annual Meeting of the Association for Computational Linguistics (Volume 1: Long Papers)*, 9440–9450. Association for Computational Linguistics. <https://doi.org/10.18653/v1/2024.acl-long.511>

[20] You Wang, Michael Pradel, and Zhongxin Liu. 2026. Are “solved issues” in SWE-bench really solved correctly? An empirical study. *Proceedings of the 2026 IEEE/ACM 48th International Conference on Software Engineering (ICSE '26)*, 169–181. Association for Computing Machinery. <https://doi.org/10.1145/3744916.3764576>

[21] Edwin B. Wilson. 1927. Probable inference, the law of succession, and statistical inference. *Journal of the American Statistical Association* 22 (158), 209–212. <https://doi.org/10.1080/01621459.1927.10502953>

[22] Claes Wohlin, Per Runeson, Martin Höst, Magnus C. Ohlsson, Björn Regnell, and Anders Wesslén. 2012. Experimentation in software engineering. Springer. <https://doi.org/10.1007/978-3-642-29044-2>

[23] Jiayi Ye, Yanbo Wang, Yue Huang, Dongping Chen, Qihui Zhang, Nuno Moniz, Tian Gao, Werner Geyer, Chao Huang, Pin-Yu Chen, Nitesh V. Chawla, and Xiangliang Zhang. 2025. Justice or Prejudice? Quantifying Biases in LLM-as-a-Judge. *The Thirteenth International Conference on Learning Representations*. OpenReview.net. <https://openreview.net/forum?id=3GTtZFiajM>

[24] Boxi Yu, Yang Cao, Yuzhong Zhang, Liting Lin, Junjielong Xu, Zhiqing Zhong, Qinghua Xu, Guancheng Wang, Jialun Cao, Shing-Chi Cheung, Pinjia He, and Lionel Briand. 2026. SWE-ABS: Adversarial benchmark strengthening exposes inflated success rates on test-based benchmark. *Proceedings of the 43rd International Conference on Machine Learning* 306, 149974–150011. PMLR. <https://proceedings.mlr.press/v306/yu26b.html>

[25] Lianmin Zheng, Wei-Lin Chiang, Ying Sheng, Siyuan Zhuang, Zhanghao Wu, Yonghao Zhuang, Zi Lin, Zhuohan Li, Dacheng Li, Eric P. Xing, Hao Zhang, Joseph E. Gonzalez, and Ion Stoica. 2023. Judging LLM-as-a-judge with MT-Bench and Chatbot Arena. *Advances in Neural Information Processing Systems 36 (NeurIPS 2023), Datasets and Benchmarks Track*, 46595–46623. <https://doi.org/10.52202/075280-2020>
