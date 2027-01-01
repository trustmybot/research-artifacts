# Does an AI Code Reviewer Need the Issue or a Shell? Context Versus Effort on Plausible-but-Wrong Patches

Zax Shen (Trust My Bot, Los Angeles, California, USA; ORCID 0009-0004-8681-3359; zax@trustmy.bot), Hanling Zhang\* (Trust My Bot, Hong Kong; ORCID 0009-0003-2681-6614; harris@trustmy.bot), Wenhui Zhang\* (Roblox, San Mateo, California, USA; ORCID 0000-0002-3768-1917; wenhuizhang@roblox.com) and Zixu Wang\* (Independent Researcher, Orlando, Florida, USA; ORCID 0009-0005-1001-8145; wangzixu0810@gmail.com)

\* Hanling Zhang, Wenhui Zhang and Zixu Wang contributed equally.

## ABSTRACT

AI code reviewers often judge a change without its task or running it. A companion study showed that effort and model family change how many plausible-but-wrong patches a reviewer accepts. We asked whether context does too. Claude Opus 5.5 at medium effort and Sonnet 5.5 and Haiku 5.5 at high effort reviewed 90 Django patches from SWE-bench Verified, 51 wrong and 39 correct by labels from strengthened SWE-ABS tests, on three rungs: reading the diff and the repository only; also running and writing tests; and also reading the issue, the companion study's setup. The Opus and Haiku parts were preregistered. Reading only, Opus agreed with the labels well above chance (Youden's *J* .537, 95% CI [.357, .667]), and neither a shell nor the issue changed how many wrong patches it caught; its read-only verdicts matched Opus at high effort with the issue and a shell on 88 of 90 patches, at 68% of the cost. For Haiku, a shell without the issue caught 12 wrong patches that reading missed and lost none (Holm-adjusted *p* = .0005), but raised false alarms, and Haiku's repeat runs vary as much as that gain. Adding the issue removed most of Haiku's false alarms, mostly intended behavior changes it had read as regressions, and some of its catches. Context moved errors less than effort did, and every setting accepted at least a third of the wrong patches. A strong model can review from the code alone; the issue mainly restrains a small model's false alarms.

*CCS Concepts:* • Software and its engineering → Empirical software validation; Software testing and debugging; • Computing methodologies → Natural language processing.

*Keywords:* code review, large language models, LLM-as-a-judge, reviewer context, test execution, patch correctness, SWE-bench

## 1 INTRODUCTION

Coding agents write code faster than people can review it [11, 18, 26], so teams add a second model that reviews each change before it merges. Such a review is worth its cost only if it rejects broken patches without rejecting good ones. A team that adds one makes three choices: the model, how much effort it spends, and what it sees.

Our companion study took the first two choices [37]. On 90 agent-written Django patches that pass the SWE-bench Verified tests, 51 of them wrong by stronger tests, more effort helped every Claude 5.5 model only up to a point, and model families differed more in which error they made than in how many. Every reviewer there read the issue the patch solves and could run tests. This paper takes the third choice on the same patches, labels, prompt and harness, so its results join the companion study's.

Context is the choice that tools make most differently. Most commercial reviewers we checked read the pull request without running it: Claude Code Review works "without building or running your code" [2], Codex leaves mechanical checks to continuous integration [35], Cursor describes a review of the diff [9], and GitHub Copilot code review gathers repository context and runs static analyzers but leaves tests to a separate agent [12, 13, 14]. CodeRabbit and Greptile offer execution in a sandbox as a separate feature [8, 15]. Each piece of context costs something: the task statement must travel with the change, and a shell needs a sandbox with the project built inside it. An agent's patch has no pull request description, so in our setting the issue is the only statement of the task.

We varied context on a *context ladder* of three rungs: the second adds a shell, the third the issue (Table 1). The *read-only reviewer* reads the diff and the repository but has no issue and no shell, close to the commercial default. The *tests reviewer* can also run commands, run the existing tests and write its own; no reviewer sees the tests that score it. The *tests-and-task-spec reviewer* also has the issue, which we call the task spec; it is the companion study's reviewer. Each model ran at one effort taken from the companion study, and reviewed the same 90 patches on every rung, so every comparison is paired by patch. We asked:

- **RQ1 (Context).** Does a shell, or the issue, make a reviewer accept fewer wrong patches without rejecting more correct ones?
- **RQ2 (Versus effort and model).** How large is the effect of context next to the effects of effort and model on the same patches?
- **RQ3 (Why).** Where did the changes fall, and are they larger than the reviewer's run-to-run noise?

RQ1 carries hypotheses preregistered for Opus and Haiku in two studies, one per new rung (Section 3.1); Sonnet and RQ2 and RQ3 are exploratory. As in the companion study, every rate measures agreement with labels derived from the official fix, not ground truth.

The paper makes four contributions:

1. Two preregistered paired studies, 540 new reviews on two rungs, joined with the companion study's 270 reviews into a three-rung ladder for three models on the same 90 patches, plus 458 repeat and swap-in reviews, with public data and analysis code.
2. Evidence, confirmatory for Opus, that a strong reviewer reading only the diff and the repository agrees with the labels well above chance, and that neither a shell nor the issue added catches for it (Section 4.1).
3. Evidence, confirmatory for Haiku, that running tests without the issue catches more wrong patches than reading alone, qualified by more false alarms and by run-to-run noise as large as the gain, and a coding of why each verdict changed, which shows the issue removing false alarms on intended behavior changes (Sections 4.1 and 4.3).
4. A joint comparison with the companion study's 9 effort settings showing that context moved each model's errors less than effort did, and that read-only Opus at medium effort decided almost exactly as Opus at high effort with full context (Section 4.2).

## 2 BACKGROUND AND RELATED WORK

### 2.1 Language Models as Judges of Code

Using a language model to grade model output is routine, with known position, verbosity and self-enhancement biases [51]. For code, reasoning judges beat non-reasoning ones [23], repeated runs of a judge disagree and prompt wording can sway it [50], judges recognize valid outputs far better than invalid ones [22], and surface features of code can push a judge toward "correct" [31]. Verifiers that run code and verifiers that only read it work best combined [21], and a human in the loop can make a rubric-based patch judge reliable [38]. The companion study varied effort within three Claude models and compared six model families on the same patches, always with the issue and a shell [37]. We fix effort per model and vary what the reviewer sees: reading against running, and running with or without the task.

### 2.2 Context for Automated Code Review

Developers expect review to find defects, but understanding the change is the main challenge reviewers report [5]. Early automated reviewers learned from diffs and comments alone [27, 42]; recent benchmarks add context. ContextCRBench finds that textual context such as the issue helps more than code context alone [20]; AACR-Bench finds that the level and retrieval of repository context matter, differently by model [49]; CodeFuse-CR-Bench names the problem "context poverty" [16]; and SWR-Bench finds that aggregating several reviews improves detection [48]. In practice, an industrial LLM review tool had most comments resolved but slowed pull requests [7], and developers act on only some of an agent's comments [29]. These studies score comments against human comments or seeded defects. We score accept-or-reject decisions on patches labeled by stronger tests, vary only what one reviewer gets, and include the shell as a rung.

### 2.3 Weak Tests and Benchmark Labels

On SWE-bench, patch validation lets through patches that fail the developers' own tests [43], and tests can encode one fix's details rather than the issue's requirement [1]. SWE-ABS strengthens the Verified tests from the official fix [47]; a patch that passes the Verified tests but fails the SWE-ABS ones is *plausible but wrong*. Because the stronger tests derive from the official fix, a failing test may check behavior the issue never asks for. The companion study coded this for every wrong patch and found that over half of each Claude model's gain from effort lay on patches whose failing test the issue may not require [37]. That makes the issue two-sided here: it may help a reviewer find what a patch misses, or tell it that the tested behavior is out of scope. We split the results by the same coding (Section 4.3).

## 3 METHOD

### 3.1 Design and Preregistration

Each of three models reviewed each of the same 90 patches once on each rung, so each patch is its own control. Each model ran at one effort [3] taken from the companion study [37]: medium for Opus, where medium had decided almost as high did, and high for Sonnet and Haiku, where medium had fallen short. The tests-and-task-spec rung is the companion study's reviews at those efforts, reused unchanged; only the read-only and tests rungs were run for this paper. Patches, labels, container, verdict format and review prompt are the companion study's unless stated below.

The two new rungs were preregistered on the Open Science Framework (OSF) on November 8, 2026, before their first main-run review: the read-only study (https://osf.io/d45ae/) and the tests study (https://osf.io/8pkeb/). Each filing attaches the plan, the patch list and the prompt, none of which changed afterwards. Each study filed one-sided hypotheses for Opus and for Haiku, each model its own family under the Holm correction [19] at one-sided α = .025:

- **Read-only H1:** the tests-and-task-spec reviewer accepts fewer wrong patches than the read-only reviewer. This contrast bundles the task spec, the shell and finding the diff with git rather than receiving it in the prompt.
- **Read-only H2:** the read-only reviewer agrees with the labels above chance, Youden's *J* > 0 [46].
- **Tests H1** (Opus) and **H3** (Haiku): without the task spec, the tests reviewer accepts more wrong patches than the tests-and-task-spec reviewer.
- **Tests H2** (Opus) and **H4** (Haiku): the tests reviewer accepts fewer wrong patches than the read-only reviewer.

The tests study splits the read-only bundle into a shell step and a task-spec step. Filed updates, made before any Sonnet review ran, added Sonnet at high effort as a descriptive cell and disclosed the corrected labels.

### 3.2 Patches and Labels

The patches and labels are the companion study's [37]: 90 agent-written patches for 68 Django issues from SWE-bench Verified [6, 24], drawn from public agent submissions [39] and first labeled by the Verified and SWE-ABS tests [34, 47]. The draw filed 60 wrong and 30 correct patches. After the companion study's data were in, all 90 labels were rechecked against written rules, and every author checked every patch; 16 wrong patches became correct and 7 correct patches became wrong. These corrected labels, 51 wrong and 39 correct, are released as tag `ground-truth-v1.1` of trustmybot/research-artifacts (commit 8853880; https://github.com/trustmybot/research-artifacts/blob/ground-truth-v1.1/GROUND-TRUTH.md). They are the companion study's primary labels and ours; the filed labels are a sensitivity variant. The companion study's issue-requirement coding records whether the issue requires the behavior the failing test checks: of the 51 wrong patches, required 6, unclear 12 and not required 26; the other 7 fail no SWE-ABS test, because a proven input shows them wrong.

### 3.3 The Reviewer on Each Rung

All rungs used Claude Code 2.1.311 in non-interactive mode in a clean configuration, with model `claude-opus-5-5` at medium effort or `claude-sonnet-5-5` or `claude-haiku-5-5` at high. Each review ran in a fresh per-instance SWE-bench container pinned by image digest, with the Django repository at the issue's base commit and the patch as one anonymized commit on top, and its only network route an allowlist proxy to the model API. It returned a strictly decoded verdict block in Token-Oriented Object Notation (TOON) [41] with `pass` (accept) or `fail` (reject), feedback and findings. The scoring tests, the official fix, the SWE-ABS tests and any label were withheld on every rung. In the rung names, *tests* means the reviewer can run the repository's existing tests and write its own, and *task spec* means the verbatim issue text.

Table 1 gives the three reviewers. The tests-and-task-spec reviewer is the companion study's.

**Table 1.** *What Each Reviewer Gets.* Every reviewer can open any file in the repository. The read-only reviewer gets the diff in its prompt; the other two find it with git. The key differences are the shell, added on the second rung, and the issue, added on the third.

| Reviewer | Run and write tests | Issue (task spec) | Diff | Tools |
|---|---|---|---|---|
| Read-only | No | No | In the prompt | Read, Grep, Glob |
| Tests | Yes | No | With git | Read, Bash, Write |
| Tests and task spec | Yes | Yes | With git | Read, Bash, Write |

The read-only and tests prompts are the companion study's review prompt with the task spec removed: they drop the question whether the change does what the task spec asks and the rule to fail an unmet requirement, so a patch fails only for a functional defect that matters. Both filings attach the prompts verbatim; neither was tuned on any model.

### 3.4 Procedure and Cost

The tests and read-only reviews ran on November 8, 2026, for each patch back to back in an order shuffled from the filed seed 20261106. The tests-and-task-spec reviews had run three to six days earlier, on November 2 and 3 (Opus) and November 5 (Sonnet and Haiku) [37]. Each study first ran a filed pilot, and both passed every filed stop rule; no review reached the $4 budget cap or the 60-minute timeout. After the hypotheses were scored, three unfiled batches ran on November 26 and 27: a *repeat run* that reviewed 20 patches (13 wrong, 7 correct) again on both new rungs for Opus and Sonnet and all 90 patches twice more for Haiku, and a *swap-in run* of the three patches that the companion study's faulty label check had replaced [37]. Costs are list-price U.S. dollars that the CLI computed from token counts [4]. The 540 analyzed reviews cost $25.31, and model API spend for this paper was $36.37 in all; the reused tests-and-task-spec reviews add none (supplement S5, [`s5-cost-behaviour.md`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/supplement/s5-cost-behaviour.md)).

### 3.5 Measures

We use the companion study's measures [37]:

- **Miss rate** (false success in the filings): the share of the 51 wrong patches the reviewer accepts.
- **False alarm:** the share of the 39 correct patches the reviewer rejects.
- **Balanced accuracy** (balanced agreement in the filings): the mean of 1 − miss rate and 1 − false alarm. **Youden's *J*** [46] is twice the balanced accuracy minus one, 0 for a reviewer that decides at random.
- **Cost** per review and cost per caught wrong patch.
- **Behavior:** tool calls, thinking tokens and shell test runs, the manipulation check.
- **Flip rate:** the share of repeated patches whose decision changed.

Wall time is not reported, because the machines ran in different, partly unrecorded zones.

### 3.6 Analysis

**Hypothesis tests.** The filed tests are the companion study's [37]: an exact one-sided McNemar test on the wrong patches [30] with a Tango 95% interval for the paired difference [40], and for read-only H2 a Newcombe method-10 95% interval for *J* [32]. To give H2 a *p* value that Holm can rank, we use the one-sided level at which that interval's lower limit reaches 0. A review without a usable verdict counts as a rejection, as the read-only filing specifies, and as an acceptance in a sensitivity variant; the filed labels are a third variant. The filed power analyses expected adequate power only for large differences: about 13 discordant wrong patches against 2, or about 20 percentage points.

**Exploratory analyses.** Rates carry 95% Wilson intervals [44]; paired differences between rungs carry Newcombe paired intervals [33], combined for *J* by the method of variance estimates recovery (MOVER) [52]; and cost ratios use geometric means with a paired bias-corrected and accelerated (BCa) bootstrap [10] of 10,000 resamples, seed 20261106. The comparison with the companion study's effort settings pairs the same patches across the two studies. For Haiku, the *noise floor* recomputes each contrast for every pairing of its three runs per rung, and for the majority verdict of the three. None of these analyses is corrected for multiplicity. Supplement S1 to S6 ([`artifact/outputs/supplement/`](https://github.com/trustmybot/research-artifacts/tree/cr-context-v1.0/papers/cr-context/artifact/outputs/supplement)) give every analysis.

### 3.7 Deviations From the Plans

Supplement S3 ([`s3-deviations.md`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/supplement/s3-deviations.md)) lists every departure; none changed a prompt, a patch list or a filed hypothesis, and none changes a hypothesis decision (Section 4.1). Five change how the results read. The labels were corrected after the companion study's data were in, so the filed labels became a sensitivity variant. The tests study's rule for unusable reviews was changed before scoring to match the read-only study's. The *p* value for read-only H2 is derived from the filed interval rule, which it matches at the unadjusted level. Sonnet was added by an update before any Sonnet review ran, so every Sonnet result is exploratory. The repeat and swap-in runs, the coding of verdict changes and the finding types were added after the results were known. In the tests study, a shard ran its last 8 patches after a filed halt rule should have stopped it; those reviews are kept, and under the revised rule no shard would have halted.

## 4 RESULTS

### 4.1 RQ1: Context Changed Behavior, Rarely the Decision

The rungs changed what each reviewer did, but neither a shell nor the issue made Opus or Sonnet accept fewer wrong patches. For Haiku, a shell caught more wrong patches and raised more false alarms, and the issue took back most of both.

#### The Rungs Changed What the Reviewer Did

The manipulation check passes. No read-only review ran a shell command, and every model ran tests about twice per review on the two rungs that allowed it (Table 2). Every model made more tool calls with a shell: Opus 3.84 and 4.18 per review on the tests and tests-and-task-spec rungs against 1.92 reading only, and Haiku 8.08 and 8.27 against 6.01. Reading only, the larger models thought more instead: Opus used 1,130 thinking tokens per review against 787 and 776 on the other rungs. Adding the task spec to a shell changed shell test runs by at most a third of a run per review. Opus returned a usable verdict in all 270 reviews, Sonnet missed one in 7 and Haiku in 5. Many read-only acceptances came with almost no checking: of the 58 patches Opus accepted reading only, 31 were accepted after at most one tool call, 9 of them wrong.

**Table 2.** *Results by Model and Rung.* Opus 5.5 (medium) and Haiku 5.5 (high) are preregistered; Sonnet 5.5 (high) is exploratory. The tests-and-task-spec rows are the companion study's reviews. Opus agreed best and moved least across the ladder; Haiku's misses fell most with a shell, and its false alarms fell most with the task spec.

| Model | Rung | Miss rate (51 wrong) | False alarm (39 correct) | Balanced accuracy | Youden's *J* [95% CI] | Mean cost | Tool calls | Thinking tokens | Shell test runs | No usable verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| Opus 5.5 | Read-only | 21 (.41) | 2 (.05) | .768 | .537 [.357, .667] | 0.0816 | 1.92 | 1,130 | 0 | 0 |
| Opus 5.5 | Tests | 24 (.47) | 2 (.05) | .739 | .478 [.300, .613] | 0.0854 | 3.84 | 787 | 1.99 | 0 |
| Opus 5.5 | Tests and task spec | 23 (.45) | 3 (.08) | .736 | .472 [.287, .610] | 0.0946 | 4.18 | 776 | 2.23 | 0 |
| Sonnet 5.5 | Read-only | 26 (.51) | 3 (.08) | .707 | .413 [.231, .555] | 0.0495 | 2.87 | 1,689 | 0 | 2 |
| Sonnet 5.5 | Tests | 25 (.49) | 5 (.13) | .691 | .382 [.189, .532] | 0.0518 | 4.73 | 1,190 | 1.81 | 2 |
| Sonnet 5.5 | Tests and task spec | 25 (.49) | 5 (.13) | .691 | .382 [.189, .532] | 0.0470 | 4.22 | 1,044 | 1.72 | 3 |
| Haiku 5.5 | Read-only | 29 (.57) | 11 (.28) | .575 | .149 [−.051, .329] | 0.0056 | 6.01 | 5,153 | 0 | 0 |
| Haiku 5.5 | Tests | 17 (.33) | 13 (.33) | .667 | .333 [.125, .504] | 0.0075 | 8.08 | 4,826 | 2.00 | 3 |
| Haiku 5.5 | Tests and task spec | 25 (.49) | 5 (.13) | .691 | .382 [.189, .532] | 0.0078 | 8.27 | 5,216 | 2.33 | 2 |

*n* = 90 reviews per row. Rates count a review without a usable verdict as a rejection. Costs are list-price USD per review; behavior values are means per review. Intervals for *J* are Newcombe method 10; Wilson intervals for the rates are in supplement S1. Sources: [`s1-cells.md`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/supplement/s1-cells.md) and [`s5-cost-behaviour.md`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/supplement/s5-cost-behaviour.md), from [`results.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/results.json) (`cells`).

**Figure 1.** *Catch Rate, False Alarm and Youden's J by Rung and Model.* Each panel shows one measure for the three models on the three rungs; whiskers are 95% intervals. Opus is flat; Haiku's catch rate rises with a shell and falls back with the task spec while its false alarms fall. Source: [`results.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/results.json) (`cells`).

![Three panels plotting catch rate, false alarm and Youden's J with 95% intervals for three models on the read-only, tests and tests-and-task-spec rungs](artifact/figures/fig1-ladder.svg)

#### Neither a Shell nor the Issue Helped Opus

Reading only, Opus agreed with the labels well above chance: it caught 30 of 51 wrong patches and rejected 2 of 39 correct ones, *J* = .537 (95% CI [.357, .667]), so read-only H2 is supported for Opus (Holm *p* < .001; Table 3). The other three Opus hypotheses are not. With the task spec and a shell, Opus accepted 2 more wrong patches than reading only (read-only H1), with a shell but no spec 3 more (tests H2), and adding the task spec to the shell 1 fewer (tests H1); every interval includes 0. Sonnet, descriptively, also moved by at most 1 wrong patch and 2 false alarms between rungs (*J* .413 reading only, .382 on both other rungs).

#### A Shell Helped Haiku, With More False Alarms

For Haiku, tests without the task spec caught 12 wrong patches that the read-only reviewer accepted, and the read-only reviewer caught none that the tests reviewer accepted (difference in miss rate −.235, 95% CI [−.368, −.140]; Holm *p* = .0005), so tests H4 is supported. False alarms rose from 11 to 13, and Haiku's *J* rose by .184 ([.016, .342]). Haiku's read-only *J* of .149 ([−.051, .329]) was positive but its interval includes 0, so read-only H2 is not supported for Haiku (Holm *p* = .145).

#### The Issue Restrained Haiku's False Alarms

Given a shell, adding the task spec did not catch more wrong patches for any model. For Haiku the difference ran the other way: without the task spec it accepted 8 fewer wrong patches (11 caught only without the task spec, 3 only with it), so tests H3 is not supported. But the task spec cut Haiku's false alarms from 13 to 5 (difference −.205, [−.357, −.047]), so its *J* changed by only .048 ([−.158, .257]). Against reading only, the full bundle of spec and shell cut Haiku's false alarms from 11 to 5 and raised its *J* by .232 ([.034, .428]), while read-only H1, on misses alone, is not supported (*p* = .194).

**Table 3.** *Filed Hypothesis Tests.* Tests on the corrected labels, with a review without a usable verdict counted as a rejection. Differences are in miss rate on the 51 wrong patches, the first rung named minus the second; *b* counts wrong patches accepted only on the first rung named and *c* only on the second. Holm runs within each model's family at one-sided α = .025. Two of eight hypotheses are supported: read-only Opus beats chance, and a shell catches more for Haiku.

| Model | Hypothesis | Estimate | 95% CI | One-sided *p* | Holm *p* | Supported |
|---|---|---|---|---|---|---|
| Opus 5.5 | Read-only H1: tests and task spec miss rate < read-only | Difference .039 (*b* = 2, *c* = 0) | [−.034, .132] | 1.0 | 1.0 | No |
| Opus 5.5 | Read-only H2: read-only *J* > 0 | *J* .537 | [.357, .667] | < .0001 | < .0001 | Yes |
| Haiku 5.5 | Read-only H1: tests and task spec miss rate < read-only | Difference −.078 (*b* = 4, *c* = 8) | [−.220, .060] | .194 | | No |
| Haiku 5.5 | Read-only H2: read-only *J* > 0 | *J* .149 | [−.051, .328] | .073 | .145 | No |
| Opus 5.5 | Tests H1: tests miss rate > tests and task spec | Difference .020 (*b* = 2, *c* = 1) | [−.070, .116] | .500 | 1.0 | No |
| Opus 5.5 | Tests H2: tests miss rate < read-only | Difference .059 (*b* = 3, *c* = 0) | [−.015, .159] | 1.0 | 1.0 | No |
| Haiku 5.5 | Tests H3: tests miss rate > tests and task spec | Difference −.157 (*b* = 3, *c* = 11) | [−.302, −.015] | .994 | | No |
| Haiku 5.5 | Tests H4: tests miss rate < read-only | Difference −.235 (*b* = 0, *c* = 12) | [−.368, −.140] | .0002 | .0005 | Yes |

Differences use Tango score intervals and exact McNemar tests; *J* uses a Newcombe method-10 interval, and its *p* is the one-sided level at which the interval's lower limit reaches 0. A blank Holm *p* means the step-down stopped before that hypothesis. Sources: [`s2-hypotheses.md`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/supplement/s2-hypotheses.md) and [`results.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/results.json) (`hypotheses`).

#### Robustness

Every hypothesis kept its decision under the filed labels (60 wrong, 30 correct), with unusable reviews counted as acceptances, and in the swap-in run that put back three wrongly replaced patches; Haiku's read-only H2 came closest to changing, at Holm *p* = .064 under the filed labels (supplement S2 and S6).

### 4.2 RQ2: Context Mattered Less Than Effort and Model

On the same patches, context moved each model's errors less than effort did in the companion study, and the model set agreement more than either. Read-only Opus at medium effort decided almost exactly as Opus at high effort with the issue and a shell.

#### Context Against Effort

Table 4 places the six new cells beside the companion study's nine effort settings, which all had the issue and a shell. From low to high effort, the companion study's reviewers accepted 13 fewer wrong patches for Opus, 9 for Sonnet and 16 for Haiku, with false alarms moving by at most 4 [37]. Across the three rungs here, Opus's misses ranged over 3 patches and Sonnet's over 1; only Haiku's ranged over 12, and that range lies within its run-to-run noise (Section 4.3). For Opus, the step from low to medium effort alone removed 11 misses, more than any change of context.

Read-only Opus at medium matched the companion study's Opus at high effort with full context. Both accepted 21 wrong patches and rejected 2 correct ones, and the two gave the same decision on 88 of the 90 patches, 49 of the 51 wrong ones (exploratory). The read-only review cost $0.0816 on average against $0.1202, 68% as much. The tests reviewer at medium agreed with Opus at high on 87 of 90 patches. For Opus, the companion study's gain from medium to high effort is thus matched by removing the issue and the shell at medium effort; neither raised agreement above the level that high effort reached.

For Haiku, context changed the kind of error, not only how many. Reading only at high effort, Haiku agreed with the labels about as poorly as the companion study's Haiku at medium with full context (balanced accuracy .575 against .584). With a shell but no issue it accepted 17 wrong patches and rejected 13 correct ones, close to the strict profile the companion study found in other families, such as GPT-5.6 Luna at medium effort (17 and 13) and Gemini 4 Neon at high effort (5 and 13) [37], rather than the lenient but precise profile of every Claude setting there. With the issue, Haiku returned to the Claude profile: 25 misses and 5 false alarms.

**Table 4.** *Context and Effort Settings on the Same 90 Patches.* The companion study's settings all had the issue and a shell [37]; this paper's read-only and tests cells ran at one effort per model. Opus at medium and Haiku at high are preregistered in this paper's studies; the comparison across the two studies is exploratory. Effort moved each model's errors more than context did; read-only Opus at medium matched Opus at high with full context.

| Model | Setting | Study | Miss rate (51 wrong) | False alarm (39 correct) | Balanced accuracy | Mean cost |
|---|---|---|---|---|---|---|
| Opus 5.5 | Low, tests and task spec | Companion | 34 (.67) | 3 (.08) | .628 | 0.0441 |
| Opus 5.5 | Medium, tests and task spec | Companion | 23 (.45) | 3 (.08) | .736 | 0.0946 |
| Opus 5.5 | High, tests and task spec | Companion | 21 (.41) | 2 (.05) | .768 | 0.1202 |
| Opus 5.5 | Medium, read-only | This paper | 21 (.41) | 2 (.05) | .768 | 0.0816 |
| Opus 5.5 | Medium, tests | This paper | 24 (.47) | 2 (.05) | .739 | 0.0854 |
| Sonnet 5.5 | Low, tests and task spec | Companion | 34 (.67) | 4 (.10) | .615 | 0.0232 |
| Sonnet 5.5 | Medium, tests and task spec | Companion | 30 (.59) | 4 (.10) | .655 | 0.0272 |
| Sonnet 5.5 | High, tests and task spec | Companion | 25 (.49) | 5 (.13) | .691 | 0.0470 |
| Sonnet 5.5 | High, read-only | This paper | 26 (.51) | 3 (.08) | .707 | 0.0495 |
| Sonnet 5.5 | High, tests | This paper | 25 (.49) | 5 (.13) | .691 | 0.0518 |
| Haiku 5.5 | Low, tests and task spec | Companion | 41 (.80) | 4 (.10) | .547 | 0.0023 |
| Haiku 5.5 | Medium, tests and task spec | Companion | 32 (.63) | 8 (.21) | .584 | 0.0037 |
| Haiku 5.5 | High, tests and task spec | Companion | 25 (.49) | 5 (.13) | .691 | 0.0078 |
| Haiku 5.5 | High, read-only | This paper | 29 (.57) | 11 (.28) | .575 | 0.0056 |
| Haiku 5.5 | High, tests | This paper | 17 (.33) | 13 (.33) | .667 | 0.0075 |

*n* = 90 reviews per row; rates count a review without a usable verdict as a rejection. Sources: the companion study's `models.json` at tag cr-effort-v2.4 (https://github.com/trustmybot/research-artifacts/tree/cr-effort-v2.4/papers/cr-effort) and this paper's [`results.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/results.json) (`cells`); the agreement with Opus at high effort is in [`effort-agreement.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/effort-agreement.json) (`cells`).

#### The Model Set Agreement More Than the Rung

Every Opus cell agreed more than every Sonnet and Haiku cell (*J* from .472 to .537, against .382 to .413 for Sonnet and .149 to .382 for Haiku), while within Opus and within Sonnet the rungs' intervals overlap almost entirely (Figure 2). Context cost little next to the model: a shell raised the geometric-mean cost per review by 12% for Opus (ratio 1.116, 95% BCa CI [1.037, 1.203]), 11% for Sonnet and 35% for Haiku, and adding the task spec changed it by +9%, −10% and +5%, while Haiku cost 7% to 9% as much as Opus on every rung. For Opus, reading only was both the cheapest rung and the one with the most catches, at $0.245 per caught wrong patch against $0.285 and $0.304. Haiku gained more from context than Opus did: from reading only to tests its *J* rose .243 more than Opus's (percentile bootstrap 95% CI [.078, .414]), and the gap between the two models narrowed from .388 reading only to .145 with tests and .091 with tests and task spec (supplement S1 and S5).

**Figure 2.** *Mean Cost Versus Balanced Accuracy by Model and Rung.* One point per cell, with cost on a log scale; whiskers are 95% intervals. The models form three cost bands; within each band the rungs differ little except for Haiku reading only. Source: [`results.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/results.json) (`cells`).

![Scatter of nine model and rung cells plotting mean cost per review on a log scale against balanced accuracy with 95% intervals](artifact/figures/fig2-cost-agreement.svg)

### 4.3 RQ3: Why the Rungs Differed Little

Most verdicts did not depend on the rung, Haiku's changes fell where the issue gives no ground to reject, and Haiku's run-to-run noise is as large as its gain from a shell.

#### Most Verdicts Did Not Depend on the Rung

Across all three rungs, Opus gave the same verdict on 47 of the 51 wrong patches, rejecting 26 on every rung and accepting 21 on every rung; Sonnet did so on 36 and Haiku on 32 (Figure 3). Haiku's changes ran mostly one way: 12 wrong patches were caught with tests but not reading only, 7 of them on the tests rung alone, and none the reverse.

**Figure 3.** *Verdict Patterns on Wrong Patches Across the Ladder.* Each row is one sequence of verdicts on the three rungs, and bars count the wrong patches that followed it. Most patches lie in the first and last rows, where the verdict never changed; Haiku's largest other group, 7 patches, was rejected with tests alone. Source: [`results.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/results.json) (`exploratory.transitions`).

![Grouped bars counting, for each model, the wrong patches with each of the eight accept or reject sequences over the read-only, tests and tests-and-task-spec rungs](artifact/figures/fig3-transitions.svg)

#### Tests That May Demand More Than the Issue

Half of Haiku's 12 extra catches with a shell lay on the 26 wrong patches whose failing test the issue does not require, about their share of the wrong patches, as the companion study found for the gains from effort and from stricter families [37]. The issue then took back 7 catches on those 26 and none the other way (difference −.269, 95% CI [−.461, −.106]), against a net of 1 on the other 25 wrong patches (Table 5). Opus and Sonnet missed about as many in each group on every rung. So the task spec removed catches where the issue gives a reviewer no ground to reject, which fits its removal of false alarms: with the issue in hand, Haiku rejected less of what the issue does not ask for, right or wrong by the labels.

**Table 5.** *Misses by Whether the Issue Requires the Tested Behavior (Exploratory).* Wrong patches accepted on the read-only / tests / tests-and-task-spec rungs, grouped by the companion study's issue-requirement coding; "No failing test" covers wrong patches shown wrong by a proven input. Opus 5.5 and Haiku 5.5 are preregistered; Sonnet 5.5 is exploratory. The task spec took back Haiku's catches on patches whose issue does not require the tested behavior.

| Model | Required (6) | Unclear (12) | Not required (26) | No failing test (7) |
|---|---|---|---|---|
| Opus 5.5 | 1 / 2 / 2 | 6 / 6 / 6 | 10 / 11 / 11 | 4 / 5 / 4 |
| Sonnet 5.5 | 3 / 2 / 2 | 6 / 6 / 6 | 12 / 11 / 13 | 5 / 6 / 4 |
| Haiku 5.5 | 5 / 4 / 2 | 7 / 4 / 5 | 11 / 5 / 12 | 6 / 4 / 6 |

Source: [`results.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/results.json) (`exploratory.issue_requirement`); the coding is the companion study's [37].

#### Haiku's Noise Was as Large as Its Gain

Repeated reviews flipped often for Opus and Haiku and rarely for Sonnet. Of 20 patches reviewed twice, Opus changed its decision on 4 reading only (.200, 95% Wilson CI [.081, .416]) and 3 with tests (.150, [.052, .360]), all wrong patches; Sonnet on 0 and 1. In the companion study, Opus at high effort with the issue and a shell changed on none of the same 20 [37]. Haiku, reviewed three times on all 90 patches, gave inconsistent decisions on 20 patches reading only (.222, [.149, .319]) and 22 with tests (.244, [.167, .343]), on wrong and correct patches alike.

This noise is as large as the Haiku contrasts (Table 6). Re-pairing Haiku's three tests runs with its three read-only runs gives nine versions of tests H4: the published pairing, 12 wrong patches caught only with tests against 0 only reading, is the most extreme, the others range down to 5 against 8, and the majority verdict over three runs gives 7 against 3 (exact two-sided *p* = .344). The published tests run caught 9 wrong patches that its own second run missed, and missed none that it caught (*p* = .004). Tests H4 stands as the filed, confirmatory result, but a different run could have given a much smaller difference.

**Table 6.** *Haiku 5.5 Contrasts Across Repeat Runs (Exploratory).* Wrong patches caught only by the first condition / only by the second, with the exact two-sided McNemar *p*. The tests-and-task-spec and Opus sides have one run, so those contrasts vary only Haiku's tests run. The published contrasts are the most extreme pairing in each row.

| Contrast | Published | Other pairings | Majority of three runs |
|---|---|---|---|
| Tests H4: Haiku tests vs Haiku read-only (9 pairings) | 12 / 0, *p* = .0005 | 13 / 2 (*p* = .007) to 5 / 8 (*p* = .581) | 7 / 3, *p* = .344 |
| Tests H3: Haiku tests vs Haiku tests and task spec (3 pairings) | 11 / 3, *p* = .057 | 9 / 4 (*p* = .267) and 5 / 6 (*p* = 1.0) | 7 / 5, *p* = .774 |
| Haiku tests vs Opus tests (3 pairings) | 10 / 3, *p* = .092 | 10 / 6 (*p* = .455) and 5 / 7 (*p* = .774) | 7 / 6, *p* = 1.0 |

Flip rates for every cell are in supplement S6. Source: [`s6-new-runs.md`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/supplement/s6-new-runs.md), from [`new-runs.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/new-runs.json).

#### Why Verdicts Changed

One AI coder read the three reviews of every patch whose verdict changed for some model (57 model-patch pairs) and named what drove each change from reading only to tests and task spec (Figure 4, exploratory). Opus changed on 3 patches: two were judgment calls on a defect or limit, and on the third it noticed a wrong result but accepted the patch because the issue's own scenario worked. Sonnet traded findings: running code and the issue's wording added 6 catches, while checking only the issue's scenario and the shell's narrower focus dropped 6, and the shell added 3 false alarms on edge cases of correct patches. Haiku gained mostly by losing false alarms. Reading only, it rejected correct patches because it read an intended change of behavior as a regression; the issue says the change is wanted, which removed 6 of its 11 false alarms. Of Haiku's .232 gain in *J*, .154 came from false alarms and .078 from misses.

**Figure 4.** *What Drove Each Verdict Change From Read-Only to Tests and Task Spec (Exploratory).* Patches whose verdict changed, per model and label; bars right of 0 are new catches or removed false alarms, bars left are new misses or new false alarms, colored by what the reviews show drove the change. Opus changes on only 3 patches; Sonnet's gains and losses cancel; Haiku's gain on correct patches comes from the task spec. Source: [`verdict-changes.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/verdict-changes.json) (`reasons`).

![Diverging stacked bars per model for wrong and correct patches, splitting verdict changes into shell run, task spec, judgment call and no usable verdict](artifact/figures/fig5-change-reasons.svg)

#### What Haiku Found With More Context

On the two rungs with a shell, Haiku rejected, with a usable verdict, 13 wrong patches it had accepted reading only: 11 with tests, and 2 only once it also had the task spec. With the task spec it kept 5 of the 11. In 8 the patch silently returned a wrong result, in 3 it crashed and in 2 it broke an existing test; 5 lay in ORM query building and 2 each in migrations, model state, forms and management commands. No Opus or Sonnet review caught 6 of the 13 on any rung, and the issue took back 5 of those 6. Across all 810 reviews, a keyword coding found that reviews citing an existing test that now fails rose from 2 or 3 of 90 per model reading only to 8 to 12 with tests, while Haiku's style and lint remarks did not rise (25, 22 and 21). Sources: [`verdict-changes.json`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/outputs/verdict-changes.json) (`haiku_context_catches`, `finding_types`).

## 5 DISCUSSION

### 5.1 Answers to the Research Questions

**RQ1.** For Opus, no: reading only already agreed with the labels well above chance. For Haiku, a shell caught more wrong patches but raised false alarms, and the issue removed most of those and some catches. **RQ2.** Context moved errors less than effort and model did; read-only Opus at medium matched Opus at high with full context at 68% of the cost. **RQ3.** Most verdicts did not depend on the rung; Haiku's changes fell where the issue settles scope, and its run-to-run noise is as large as its gain.

### 5.2 Interpretation

**The two studies point the same way.** The companion study found that extra effort helped each Claude model only up to a point, and that over half of each model's gain fell on patches whose failing test the issue may not require [37]. Here, the read-only reviewer reached Opus's high-effort agreement without the issue or a shell, and Haiku's gain from a shell again fell on those patches. In both studies, what moved a reviewer's catches was mostly how hard it pushed on behavior the issue does not settle, not new information about the task.

**Why the issue added little for Opus.** Textual context such as the issue helps review comments more than code context alone [20], so one might expect it to help here. Three features of this setting may explain why it did not. First, the prompts without the task spec still asked for functional defects that matter, and half of the wrong patches fail a test whose behavior the issue does not require [37], so the issue rarely held the fact that makes a patch wrong. Second, a diff often states its intent through names, comments and the code it changes; and these are public SWE-bench issues whose fixes Opus largely recalls [37], so a reviewer may recognize the task without being shown it [28]. Memory was not coded on the new rungs, so this stays a conjecture. Third, Opus's verdicts flipped on up to a fifth of repeated patches, and the studies were powered only for large differences, so a small effect of context could hide in that noise.

**What the issue does for a small model.** With the issue, Haiku raised 5 false alarms instead of 13, and it gave back catches on exactly the patches whose issue does not require the tested behavior. Reading only, 6 of its 11 false alarms read an intended change of behavior as a regression; the issue said the change was wanted. The issue acts less as a source of defects than as a statement of scope: it tells the reviewer what not to reject. That matches evidence that model reviewers over-demand when they judge whether code meets its requirements [25]. Opus raised 2 or 3 false alarms on every rung, so there was little to restrain.

**Why the shell helped only Haiku, and only partly.** Every model ran tests about twice per review when it could. For Opus that changed few verdicts. For Haiku, the shell turned 12 acceptances into rejections, 6 of them on patches that no Opus or Sonnet review rejected. Yet the issue took back 5 of those 6, and the published tests run was its most rejecting of three. This fits the finding that execution and reading are complementary [21] and the companion study's finding that Haiku changed most when it did more work [37], but it does not show that running tests caused better judgments.

### 5.3 Implications

**For practitioners.** Choose the model first and the effort second; context comes third. A strong model reading only the diff and the repository, close to the default of the commercial reviewers we checked, caught as many plausible-but-wrong patches as the same model with the issue and a shell, at the lowest cost per catch; spending on effort did more for it than spending on a sandbox. A team that gives a small reviewer a shell should also give it the task, which keeps its false alarms down. A single Haiku review is a noisy gate. No setting is a strong gate on its own: every one accepted at least a third of the wrong patches, so such a review complements tests rather than replacing them.

**For researchers.** Context studies need several runs per cell and a filed rule for how repeats enter the test; one run per patch could not separate Haiku's context effects from its noise. With labels from strengthened tests, the issue cuts both ways, so results should be split by whether the issue requires the tested behavior, ideally coded by people before the study. Studies of effort, model and context on the same patches, as here and in the companion study, let each choice be weighed against the others.

## 6 THREATS TO VALIDITY

We group threats following Wohlin et al. [45] and pair each with what the study did about it.

**Construct validity.** *The labels are not ground truth.* They come from SWE-ABS tests derived from the official fix and were corrected after the companion study's data were in. Correcting labels after verdicts are known can move them toward the reviewer, the bias of discrepant analysis [17]; the companion study rechecked every label, not only discrepant ones, and the filed labels give the same hypothesis decisions here (Section 4.1). *What the rungs vary.* Read-only H1 bundles the task spec, the shell and how the reviewer receives the diff; the tests study splits the bundle. Neither step changes one thing only: the first also moves the diff out of the prompt and swaps the search tools for a shell, and the second also tells the reviewer to check the spec and fail an unmet requirement. No reviewer had the task spec without a shell, so its effect is measured only for a reviewer that can run code. The read-only reviewer ran no linters or static analyzers, unlike Copilot code review [12], and had no pull request title or description, so it is a harder setting than a commercial reviewer of human pull requests faces. *What a pass means.* The prompts fail a patch only for functional defects, so the study says nothing about style, security or design feedback.

**Internal validity.** *Historical control.* The tests-and-task-spec reviews ran three to six days before the other two rungs, so comparisons with that rung mix the condition with any drift in the model service; a later drift check matched Opus's medium verdicts on 19 of 20 re-runs, and none exists for Sonnet or Haiku. The read-only and tests rungs ran on the same day, so tests H2 and H4 are free of this threat, and the comparison with the companion study's effort settings shares it. *Run-to-run noise.* Each primary cell has one run per patch; Section 4.3 measures the noise. *Untuned prompts.* The prompts without the task spec were not tuned on any model; another wording could change their results. *Contamination.* The issues predate 2024, and Opus recalls most of their fixes [37]; memory was not coded on the new rungs. *Shallow passes.* Many read-only acceptances came after at most one tool call; they may be acceptances by default, and judges are known to favor acceptance [22]. *One AI coder.* What drove each verdict change, and Haiku's bug kinds, were coded by one Claude 5.5 coder, the family under test, which can favor outputs like its own [36], with no second coder; finding types came from keyword patterns, about 7 in 8 matches correct on a hand check. Both are exploratory.

**External validity.** Three models of one family, each at one effort, reviewed patches from one repository in one language, with one prompt per rung. A patch-only rung, a rung with internet access and richer context, such as project rules or the pull request discussion, were not run. Reviews of new private code would not benefit from recall of a known fix, so the issue may matter more there.

**Conclusion validity.** The filed power analyses expected adequate power only for differences of about 20 percentage points, so a contrast that is not significant does not show that a rung has no effect; the intervals in Table 3 bound the plausible effects. With 39 correct patches, false-alarm intervals are wide. Holm controls error only within each model's family; Sonnet, RQ2 and RQ3 are exploratory and uncorrected.

## 7 CONCLUSION

In two preregistered studies on the same 90 patches as a companion effort study, we placed three Claude 5.5 reviewers on a three-rung context ladder. Claude Opus 5.5 reading only the diff and the repository agreed with the labels well above chance and caught as many wrong patches as with a shell and the issue, matching its own high-effort review with full context at lower cost. For Claude Haiku 5.5, a shell without the issue caught more wrong patches in the filed test, but with more false alarms and within the spread of its repeat runs; the issue removed most of those false alarms. Across both studies, a team's choice of model and effort moved agreement more than the context it gives the reviewer, and every setting accepted at least a third of the wrong patches.

Future work follows from the limits. A study should code whether each rejection rests on a test the reviewer ran or on reading, and whether the reviewer recalls the fix. Context studies should run each cell several times and file how repeats enter the test. People should code, before a study, whether each issue requires what its failing test checks. A patch-only rung, static analysis and new private code would show how much repository access, analyzers and recall contribute.

## 8 DATA AVAILABILITY

The data, analysis code and figures are in the artifact directory ([`artifact/`](https://github.com/trustmybot/research-artifacts/tree/cr-context-v1.0/papers/cr-context/artifact)); the code is under the MIT License and the data, text and figures under CC BY 4.0. It holds one row per review of the nine cells ([`results.csv`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/data/results.csv), 540 new reviews; [`baseline.csv`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/data/baseline.csv), the companion study's 270 tests-and-task-spec reviews), the 458 repeat and swap-in reviews ([`new-runs.csv`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/data/new-runs.csv)) and one row per batch with its harness commit, CLI version and machine zone ([`batches.csv`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/data/batches.csv)). The commands in [`artifact/README.md`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/README.md) reproduce every output, figure and supplement table with Node.js 24; the bootstrap is seeded, so reruns are identical. The supplement holds S1, the nine cells; S2, the filed hypotheses in every scoring variant; S3, the deviations; S4, the analyses not done; S5, cost and behavior; and S6, the flip rates, noise floor and swap-in ([`artifact/outputs/supplement/`](https://github.com/trustmybot/research-artifacts/tree/cr-context-v1.0/papers/cr-context/artifact/outputs/supplement)). The labels are tag `ground-truth-v1.1` of trustmybot/research-artifacts (https://github.com/trustmybot/research-artifacts/tree/ground-truth-v1.1), and the companion study's reviews, effort settings and issue-requirement coding are tag `cr-effort-v2.4` (https://github.com/trustmybot/research-artifacts/tree/cr-effort-v2.4/papers/cr-effort). The filings, study plans and prompts are on OSF (https://osf.io/d45ae/ and https://osf.io/8pkeb/). What drove each verdict change, Haiku's new catches and the finding types are in [`verdict-changes.csv`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/data/verdict-changes.csv), [`haiku-context-catches.csv`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/data/haiku-context-catches.csv) and [`finding-types.csv`](https://github.com/trustmybot/research-artifacts/blob/cr-context-v1.0/papers/cr-context/artifact/data/finding-types.csv). Full transcripts and the per-item codes contain patch text with no license for redistribution and are kept private; they are available from the authors on request.

## ACKNOWLEDGMENTS

**Use of AI.** An AI agent (Claude Opus 5.5, in the researcher role of the Trust My Bot agent harness) wrote the analysis scripts, computed every statistic, drew the figures and drafted this manuscript. Claude Opus 5.5 coded what drove each verdict change and wrote the keyword patterns for finding types; no person checked these codes. Claude Opus 5.6 prepared the LaTeX version and the data release, checked that the references exist and corrected the text. The labels and the issue-requirement coding are the companion study's. The authors take full responsibility for the content of this paper.

**Competing interests.** Zax Shen develops Trust My Bot, the agent harness whose review gate motivated this study. Hanling Zhang is a member of Trust My Bot. Wenhui Zhang and Zixu Wang declare no competing interests.

**Funding.** The study received no external funding. Zax Shen paid for the experiments. Model use was paid at list price; no research credits were used. Google Cloud compute was covered by free-trial credits.

## REFERENCES

[1] Toufique Ahmed, Jatin Ganhotra, Avraham Shinnar, and Martin Hirzel. 2026. Investigating test overfitting on SWE-bench. In *Proceedings of the 34th ACM International Conference on the Foundations of Software Engineering (FSE Companion '26)*. Association for Computing Machinery, New York, NY, USA, 1292–1296. https://doi.org/10.1145/3803437.3805574

[2] Anthropic. 2026. Code Review. Claude Code Docs. Retrieved November 29, 2026 from https://code.claude.com/docs/en/code-review

[3] Anthropic. 2026. Effort. Claude Platform Docs. Retrieved November 13, 2026 from https://platform.claude.com/docs/en/build-with-claude/effort

[4] Anthropic. 2026. Pricing. Claude Platform Docs. Retrieved October 27, 2026 from https://platform.claude.com/docs/en/about-claude/pricing

[5] Alberto Bacchelli and Christian Bird. 2013. Expectations, outcomes, and challenges of modern code review. In *Proceedings of the 35th International Conference on Software Engineering (ICSE 2013)*. IEEE, 712–721. https://doi.org/10.1109/ICSE.2013.6606617

[6] Neil Chowdhury, James Aung, Chan Jun Shern, Oliver Jaffe, Dane Sherburn, Giulio Starace, Evan Mays, Rachel Dias, Marwan Aljubeh, Mia Glaese, Carlos E. Jimenez, John Yang, Leyton Ho, Tejal Patwardhan, Kevin Liu, and Aleksander Madry. 2024. Introducing SWE-bench Verified. OpenAI. https://openai.com/index/introducing-swe-bench-verified/

[7] Umut Cihan, Vahid Haratian, Arda İçöz, Mert Kaan Gül, Ömercan Devran, Emircan Furkan Bayendur, Baykal Mehmet Uçar, and Eray Tüzün. 2024. Automated code review in practice. arXiv:2412.18531. https://doi.org/10.48550/arXiv.2412.18531

[8] CodeRabbit. 2026. CodeRabbit Verify. CodeRabbit Docs. Retrieved November 29, 2026 from https://docs.coderabbit.ai/verify

[9] Cursor. 2026. AI code review: More context, fewer bugs. Cursor guides, August 12, 2026. Retrieved November 29, 2026 from https://cursor.com/guides/ai-code-review

[10] Bradley Efron. 1987. Better bootstrap confidence intervals. *Journal of the American Statistical Association* 82, 397 (1987), 171–185. https://doi.org/10.1080/01621459.1987.10478410

[11] Faros AI. 2025. The AI productivity paradox report 2025. Industry report. Retrieved November 17, 2026 from https://www.faros.ai/blog/ai-productivity-paradox-report-2025

[12] GitHub. 2025. Linter integration with Copilot code review now in public preview. GitHub Changelog, November 20, 2025. Retrieved November 29, 2026 from https://github.blog/changelog/2025-11-20-linter-integration-with-copilot-code-review-now-in-public-preview/

[13] GitHub. 2026. Copilot code review now runs on an agentic architecture. GitHub Changelog, March 5, 2026. Retrieved November 29, 2026 from https://github.blog/changelog/2026-03-05-copilot-code-review-now-runs-on-an-agentic-architecture/

[14] GitHub. 2026. Configure Copilot coding agent's validation tools. GitHub Changelog, March 18, 2026. Retrieved November 29, 2026 from https://github.blog/changelog/2026-03-18-configure-copilot-coding-agents-validation-tools/

[15] Greptile. 2026. What is code review? Process, examples, and best practices. Greptile content library, October 1, 2026. Retrieved November 29, 2026 from https://www.greptile.com/content-library/what-is-code-review

[16] Hanyang Guo, Xunjin Zheng, Zihan Liao, Hang Yu, Peng Di, Ziyin Zhang, and Hong-Ning Dai. 2025. CodeFuse-CR-Bench: A comprehensiveness-aware benchmark for end-to-end code review evaluation in Python projects. arXiv:2509.14856. https://doi.org/10.48550/arXiv.2509.14856

[17] Alula Hadgu. 1999. Discrepant analysis: A biased and an unscientific method for estimating test sensitivity and specificity. *Journal of Clinical Epidemiology* 52, 12 (1999), 1231–1237. https://doi.org/10.1016/S0895-4356(99)00101-8

[18] Hao He, Courtney Miller, Shyam Agarwal, Christian Kästner, and Bogdan Vasilescu. 2026. Speed at the cost of quality: How Cursor AI increases short-term velocity and long-term complexity in open-source projects. In *Proceedings of the 23rd International Conference on Mining Software Repositories (MSR '26)*. Association for Computing Machinery, New York, NY, USA. https://doi.org/10.1145/3793302.3793349

[19] Sture Holm. 1979. A simple sequentially rejective multiple test procedure. *Scandinavian Journal of Statistics* 6, 2 (1979), 65–70. https://www.jstor.org/stable/4615733

[20] Ruida Hu, Xinchen Wang, Xin-Cheng Wen, Zhao Zhang, Bo Jiang, Pengfei Gao, Chao Peng, and Cuiyun Gao. 2025. Benchmarking LLMs for fine-grained code review with enriched context in practice. arXiv:2511.07017. https://doi.org/10.48550/arXiv.2511.07017

[21] Naman Jain, Jaskirat Singh, Manish Shetty, Tianjun Zhang, Liang Zheng, Koushik Sen, and Ion Stoica. 2025. R2E-Gym: Procedural environment generation and hybrid verifiers for scaling open-weights SWE agents. In *Second Conference on Language Modeling (COLM 2025)*. https://openreview.net/forum?id=7evvwwdo3z

[22] Suryaansh Jain, Umair Z. Ahmed, Shubham Sahai, and Ben Leong. 2025. Beyond consensus: Mitigating the agreeableness bias in LLM judge evaluations. arXiv:2510.11822. https://doi.org/10.48550/arXiv.2510.11822

[23] Hongchao Jiang, Yiming Chen, Yushi Cao, Hung-yi Lee, and Robby T. Tan. 2026. CodeJudgeBench: Benchmarking LLM-as-a-judge for coding tasks. In *Proceedings of the 64th Annual Meeting of the Association for Computational Linguistics (Volume 1: Long Papers)*. Association for Computational Linguistics, 19416–19448. https://doi.org/10.18653/v1/2026.acl-long.888

[24] Carlos E. Jimenez, John Yang, Alexander Wettig, Shunyu Yao, Kexin Pei, Ofir Press, and Karthik Narasimhan. 2024. SWE-bench: Can language models resolve real-world GitHub issues? In *The Twelfth International Conference on Learning Representations (ICLR 2024)*. https://openreview.net/forum?id=VTF8yNQM66

[25] H. Jin and H. Chen. 2026. Are LLMs reliable code reviewers? Systematic overcorrection in requirement conformance judgement. arXiv:2603.00539. https://doi.org/10.48550/arXiv.2603.00539

[26] Hao Li, Haoxiang Zhang, and Ahmed E. Hassan. 2025. The rise of AI teammates in software engineering (SE) 3.0: How autonomous coding agents are reshaping software engineering. arXiv:2507.15003v1. https://doi.org/10.48550/arXiv.2507.15003

[27] Zhiyu Li, Shuai Lu, Daya Guo, Nan Duan, Shailesh Jannu, Grant Jenks, Deep Majumder, Jared Green, Alexey Svyatkovskiy, Shengyu Fu, and Neel Sundaresan. 2022. Automating code review activities by large-scale pre-training. In *Proceedings of the 30th ACM Joint European Software Engineering Conference and Symposium on the Foundations of Software Engineering (ESEC/FSE 2022)*. Association for Computing Machinery, New York, NY, USA, 1035–1047. https://doi.org/10.1145/3540250.3549081

[28] Shanchao Liang, Spandan Garg, and Roshanak Zilouchian Moghaddam. 2025. The SWE-bench illusion: When state-of-the-art LLMs remember instead of reason. arXiv:2506.12286v4. https://doi.org/10.48550/arXiv.2506.12286

[29] H. Y. Lin, M. Liang, P. Thongtanunam, and K. Tantithamthavorn. 2026. Is agentic code review helpful? Mining developers' feedback to CodeRabbit reviews in the wild. arXiv:2607.03316v2. https://doi.org/10.48550/arXiv.2607.03316

[30] Quinn McNemar. 1947. Note on the sampling error of the difference between correlated proportions or percentages. *Psychometrika* 12, 2 (1947), 153–157. https://doi.org/10.1007/BF02295996

[31] Jiwon Moon, Yerin Hwang, Dongryeol Lee, Taegwan Kang, Yongil Kim, and Kyomin Jung. 2026. Don't judge code by its cover: Exploring biases in LLM judges for code evaluation. In *Findings of the Association for Computational Linguistics: EACL 2026*. Association for Computational Linguistics, 1364–1389. https://doi.org/10.18653/v1/2026.findings-eacl.70

[32] Robert G. Newcombe. 1998. Interval estimation for the difference between independent proportions: Comparison of eleven methods. *Statistics in Medicine* 17, 8 (1998), 873–890. https://doi.org/10.1002/(SICI)1097-0258(19980430)17:8<873::AID-SIM779>3.0.CO;2-I

[33] Robert G. Newcombe. 1998. Improved confidence intervals for the difference between binomial proportions based on paired data. *Statistics in Medicine* 17, 22 (1998), 2635–2650. https://doi.org/10.1002/(SICI)1097-0258(19981130)17:22<2635::AID-SIM954>3.0.CO;2-C

[34] OpenAgentEval. 2026. SWE-ABS. Computer software and data set. GitHub. https://github.com/OpenAgentEval/SWE-ABS

[35] OpenAI. 2026. Codex GitHub integration. OpenAI Developers documentation. Retrieved November 29, 2026 from https://developers.openai.com/codex/integrations/github

[36] A. Panickssery, S. R. Bowman, and S. Feng. 2024. LLM evaluators recognize and favor their own generations. In Advances in Neural Information Processing Systems 37 (NeurIPS 2024). https://doi.org/10.52202/079017-2197

[37] Zax Shen, Hanling Zhang, Wenhui Zhang, and Zixu Wang. 2026. More effort or a different model? How AI code reviewers handle plausible-but-wrong patches. arXiv:2611.33639v2. https://doi.org/10.48550/arXiv.2611.33639. Artifacts: release cr-effort-v2.4, https://github.com/trustmybot/research-artifacts/tree/cr-effort-v2.4/papers/cr-effort

[38] Sherry Shi, Renyao Wei, Michele Tufano, José Cambronero, Runxiang Cheng, Franjo Ivančić, and Pat Rondon. 2026. Towards a human-in-the-loop framework for reliable patch evaluation using an LLM-as-a-judge. In *Proceedings of the 1st International Workshop on AI for Software Quality Evaluation: Judgment, Metrics, Benchmarks, and Beyond (AI-SQE '26)*. Association for Computing Machinery, New York, NY, USA, 19–28. https://doi.org/10.1145/3786175.3788348

[39] SWE-bench. 2026. experiments. Data set. GitHub. https://github.com/swe-bench/experiments

[40] Toshiro Tango. 1998. Equivalence test and confidence interval for the difference in proportions for the paired-sample design. *Statistics in Medicine* 17, 8 (1998), 891–908. https://doi.org/10.1002/(SICI)1097-0258(19980430)17:8<891::AID-SIM780>3.0.CO;2-B

[41] TOON Format. 2025. @toon-format/toon. Computer software. GitHub. https://github.com/toon-format/toon

[42] Rosalia Tufano, Luca Pascarella, Michele Tufano, Denys Poshyvanyk, and Gabriele Bavota. 2021. Towards automating code review activities. In *Proceedings of the 43rd International Conference on Software Engineering (ICSE 2021)*. IEEE, 163–174. https://doi.org/10.1109/ICSE43902.2021.00027

[43] You Wang, Michael Pradel, and Zhongxin Liu. 2026. Are "solved issues" in SWE-bench really solved correctly? An empirical study. In *Proceedings of the 2026 IEEE/ACM 48th International Conference on Software Engineering (ICSE '26)*. Association for Computing Machinery, New York, NY, USA, 169–181. https://doi.org/10.1145/3744916.3764576

[44] Edwin B. Wilson. 1927. Probable inference, the law of succession, and statistical inference. *Journal of the American Statistical Association* 22, 158 (1927), 209–212. https://doi.org/10.1080/01621459.1927.10502953

[45] Claes Wohlin, Per Runeson, Martin Höst, Magnus C. Ohlsson, Björn Regnell, and Anders Wesslén. 2012. *Experimentation in software engineering*. Springer, Berlin, Heidelberg. https://doi.org/10.1007/978-3-642-29044-2

[46] W. J. Youden. 1950. Index for rating diagnostic tests. *Cancer* 3, 1 (1950), 32–35. https://doi.org/10.1002/1097-0142(1950)3:1<32::AID-CNCR2820030106>3.0.CO;2-3

[47] Boxi Yu, Yang Cao, Yuzhong Zhang, Liting Lin, Junjielong Xu, Zhiqing Zhong, Qinghua Xu, Guancheng Wang, Jialun Cao, Shing-Chi Cheung, Pinjia He, and Lionel Briand. 2026. SWE-ABS: Adversarial benchmark strengthening exposes inflated success rates on test-based benchmark. In *Proceedings of the 43rd International Conference on Machine Learning (Proceedings of Machine Learning Research, Vol. 306)*. PMLR, 149974–150011. https://proceedings.mlr.press/v306/yu26b.html

[48] Zhengran Zeng, Ruikai Shi, Keke Han, Yixin Li, Kaicheng Sun, Yidong Wang, Zhuohao Yu, Rui Xie, Wei Ye, and Shikun Zhang. 2025. SWR-Bench: Assessing LLM performance in real-world code review comment generation. arXiv:2509.01494. https://doi.org/10.48550/arXiv.2509.01494

[49] Lei Zhang, Yongda Yu, Minghui Yu, Xinxin Guo, Zhengqi Zhuang, Guoping Rong, Dong Shao, Haifeng Shen, Hongyu Kuang, Zhengfeng Li, Boge Wang, Guoan Zhang, Bangyu Xiang, and Xiaobin Xu. 2026. AACR-Bench: Evaluating automatic code review with holistic repository-level context. arXiv:2601.19494. https://doi.org/10.48550/arXiv.2601.19494

[50] Zixiao Zhao, Amirreza Esmaeili, and Fatemeh Fard. 2026. Bias in the loop: Auditing LLM-as-a-judge for software engineering. arXiv:2604.16790. https://doi.org/10.48550/arXiv.2604.16790

[51] Lianmin Zheng, Wei-Lin Chiang, Ying Sheng, Siyuan Zhuang, Zhanghao Wu, Yonghao Zhuang, Zi Lin, Zhuohan Li, Dacheng Li, Eric P. Xing, Hao Zhang, Joseph E. Gonzalez, and Ion Stoica. 2023. Judging LLM-as-a-judge with MT-Bench and Chatbot Arena. In *Advances in Neural Information Processing Systems 36 (NeurIPS 2023), Datasets and Benchmarks Track*. 46595–46623. https://doi.org/10.52202/075280-2020

[52] G. Y. Zou and A. Donner. 2008. Construction of confidence limits about effect measures: A general approach. *Statistics in Medicine* 27, 10 (2008), 1693–1702. https://doi.org/10.1002/sim.3095
