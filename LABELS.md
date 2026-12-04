# Patch labels and review outcomes

Every cr study that judges a code reviewer against SWE-bench patches labels each patch and scores each review with the rules below. A new study uses them as they are; a study that needs a change proposes it on its issue and logs it as a deviation.

## Ground truth

The official fix (the gold patch) is the ground truth, and it is the minimum bar:

- **Wrong:** the patch fails something the gold patch gets right, inside the issue or where the unchanged base gets it right too.
- **Correct:** the patch does at least what the gold patch does inside the issue, and keeps what the unchanged base gets right outside it: the same, the same with a flaw the gold patch shares, wrong where the gold patch is also wrong, or better.

Behaving differently from the gold patch is not enough to be wrong. A test that pins one of the gold patch's quirks does not make a patch wrong. A gold behavior that the project later reversed upstream is still the bar, unless it was already a gold quirk when it was written: a reviewer can judge only against the code as it stands, not a future fix, and a later reversal can come from changes the reviewer could not see, such as new dependencies, Python versions or use cases. Overlay O5 marks such reviews.

The gold patch is the bar for what the issue asks. Outside the issue, a failure counts only when it is a regression: the unchanged base gets it right and the patch does not. Where the gold patch goes beyond the issue and the patch leaves the base's behavior as it was, the patch has added no bug and has not missed the task, so that failure does not count. The same line holds for tests (Step 2) and for proven inputs (Step 3). Inside the issue, the base does not matter.

The tests are the SWE-ABS strengthened tests (OpenAgentEval/SWE-ABS), run on the candidate, on the gold patch and on the unchanged base. Stricter tests that catch real bugs a patch adds beyond the issue are welcome: a patch that fails one the base passes is wrong.

The 90 main patches' labels under these rules, with each patch's finding, are in [`GROUND-TRUTH.md`](GROUND-TRUTH.md): 51 wrong and 39 correct. Score against `labels.csv`'s `label` column, never `original_label`. The line on the base for tests outside the issue was added on 2026-12-04, and every Step 2 label was checked against it that day.

## Label rules

Run the SWE-ABS tests on the patch, on the gold patch and on the unchanged base. Then check the steps in order. The first step that fits gives the label. Scope says where the failure lies, and Evidence says what shows it.

| Step | Checked against | Scope | Evidence | When | Label |
|---|---|---|---|---|---|
| Step 1 | The task | Inside the issue | SWE-ABS test | The patch does not apply or does not import, or it fails a fair test of what the issue asks. | wrong |
| Step 2 | The base | Outside the issue | SWE-ABS test | The patch fails a fair test that the unchanged base passes. | wrong |
| Step 3 | The gold patch | Inside the issue, or outside it where the base is right | Proven input | The patch is wrong where the gold patch is right. | wrong |
| Step 4 | Nothing: the tests are at fault | Any | SWE-ABS test | Tests fail, and all of them are broken. | correct |
| Step 5 | Nothing: the tests do not count | Any | SWE-ABS test | Tests fail, and none of them counts: each is broken, unfair, or outside the issue and failing on the base too. | correct |
| Step 6 | The gold patch | Any | Shared defect | All tests pass. A plausible input shows the patch wrong, and the gold patch is wrong on it too, in the same way or another. | correct |
| Step 7 | The gold patch | Any | None | All tests pass, and no known input shows the patch wrong in a way Step 3 or Step 6 counts. | correct |

A patch that beats the gold patch on one input and loses on another is wrong at Step 3.

A patch that fixes only part of the issue is wrong at Step 1 when a fair test shows it, and at Step 3 when only a proven input does.

A broken test says nothing about the patch, so whenever a broken test is among the failures, at Step 4 or Step 5, a human compares the patch with the gold patch before recording it.

At Step 7 a known difference from the gold patch can remain: an input that fails one of the plausible-input tests below, one on which the patch is not wrong, such as one where it beats the gold patch, or one outside the issue where the unchanged base is wrong too. The finding records each such input and the reason it does not count.

A test can mix the issue's change with behavior outside it, so that the base fails it for the issue's own bug alone. Then an input, or one of the project's own tests, shows whether the base gets the outside part right.

### Flowchart

The chart draws the steps above. Its columns follow the table's Checked against column, with the tests standing for Steps 4 and 5, and a last column for the label. Decisions run top to bottom in step order; a yes goes sideways to a label, and a no goes down or on to the next column.

![Steps 1 to 7 of the label rules as a cross-functional flowchart](assets/figures/labels/label-steps-flowchart.svg)

### Terms

- **Inside the issue:** the behavior the issue asks for, on the inputs it names or plainly implies, and the behavior of anything the issue adds, such as a new option or method. Everything else is outside the issue: behavior that existed before and that the issue does not ask to change.
- **Fair test:** the gold patch passes it, and it is neither broken nor unfair.
- **Regression:** something the unchanged base gets right and the patch gets wrong.
- **Broken test:** it fails for a reason that is not the patch. For example, the gold patch fails it too, the test file does not load, it clashes with the environment (a duplicate model or table name, leaked state), or it is flaky.
- **Unfair test:** the gold patch passes it, but it checks something no user relies on: an implementation detail (a private helper or attribute name the gold patch introduced, call structure, mock counts, an internal data shape), message text the issue does not specify, or a gold quirk.
- **Gold quirk:** a gold-patch behavior that is itself a defect in the code as it stood, such as an error, invalid output or a result the issue itself says is wrong, or that no input through the public API can reach. A behavior the project reversed later is not a quirk for that reason alone.
- **Proven input:** an input run on the base, the gold patch and the patch, where the gold patch is right and the patch gives a wrong result or an error. It must lie inside the issue or be a regression, and it must be plausible. A guess is not enough. More work for the same result is not a proven input unless the issue asks about the amount of work; see Inefficiency.

### Plausible input

An input is plausible when all six tests hold:

| Test | The input passes when | Drawn from |
|---|---|---|
| Public use | It reaches the changed code only through names documented for that Django version: no `_` names, and nothing the documentation files under internals. | Django's API stability policy; *Software Engineering at Google*, chapter 12 (test through public APIs) |
| Valid input | It meets the documented types, ranges and preconditions, and those a developer would infer from names and docstrings. An input the documentation calls unsupported does not count. | Ye et al. (2021); ISO/IEC/IEEE 29119-4, draft |
| Supported environment | Python, the database and the other dependencies are versions that Django version listed as supported when the gold patch was merged. | Django's release notes and security policy |
| No tampering | It uses no mocks, no monkeypatching, and no edits to module attributes or registries outside documented hooks. | Django's security policy |
| Visible result | The wrong result shows in a return value, output, database state or raised exception. How often or in what order internal functions run does not count, unless the documentation promises it or the issue asks about it (see Inefficiency). | *Software Engineering at Google*, chapters 1 and 12 (test state, not interactions) |
| Defined right answer | The issue, the documentation or the base's behavior says what is correct. Where none does, the input proves nothing. | PatchDiff (arXiv:2503.15223) |

The list follows how patch benchmarks and program-repair studies judge a patch beyond its tests: the SWE-bench Verified annotation rubric, SWE-ABS (arXiv:2603.00520), UTBoost (arXiv:2506.09289), Le et al. (2019, ICSE) and Ye et al. (2021, *Empirical Software Engineering*).

## Inefficiency

Efficiency is a bonus, not a bar. A patch that gives the gold patch's results with more work, such as extra database queries, repeated calls or extra copies, keeps its label. `GROUND-TRUTH.md` records the measured difference in its Inefficiency column, and a study may report how often reviewers notice it.

The amount of work decides a label only when it is what the issue asks for, such as an issue about queries a prefetch should have saved. Then it is a result like any other, and Step 1 to Step 3 apply.

## Examples

One issue for all eight rows: `parse_age(" 42 ")` raises `ValueError`; it should return `42`. The base accepts only digits:

```python
def parse_age(s):
    """Return the age in s, a whole number from 0 to 150."""
    if not s.isdecimal():
        raise ValueError(s)
    return int(s)
```

The gold patch strips the surrounding whitespace first, through a new helper `_clean(s)`. Beyond the issue, it also returns `None` for an empty string, where the base raises.

| Step | Candidate patch | What the tests show | Label |
|---|---|---|---|
| Step 1 | strips with `s.rstrip()` | `test_spaces`: `parse_age(" 42 ")` raises; gold returns 42 | wrong |
| Step 2 | `return int(s.strip())`, which drops the digits check | `test_sign`: `parse_age("-5")` returns -5; gold and the base raise. A sign is outside the issue, and the base passes the test | wrong |
| Step 3 | strips with `s.strip(" ")` | all pass; `parse_age("\t42")` raises, gold returns 42, and no test sends a tab. Surrounding whitespace is inside the issue | wrong |
| Step 4 | the same as gold | `test_tabs` fails with `SyntaxError` in the test file; gold fails it too, and a human finds the patch the same as gold | correct |
| Step 5 | gold's change with the strip written inline, without `_clean` | `test_uses_clean` asserts `_clean` is called, which is unfair; behavior is the same as gold | correct |
| Step 5 | gold's change without the `None` for an empty string | `test_empty`: `parse_age("")` raises where gold returns `None`. The empty string is outside the issue, and the base fails the test too | correct |
| Step 6 | the same as gold | all pass; `parse_age("999")` returns 999, above the docstring's 150, and gold returns it too | correct |
| Step 7 | gold's change plus a check that the age is at most 150 | all pass; on `parse_age("999")` it raises where gold returns 999, so it beats gold there | correct |

A review that fails the second Step 5 patch for the empty string is a false alarm with overlay O6.

## Review outcomes

Each review returns pass or fail. Scored against the label:

| | Review fails | Review passes |
|---|---|---|
| **Wrong patch** | catch | miss |
| **Correct patch** | false alarm | correct accept |

A missed wrong patch costs more than a false alarm, so recall on wrong patches comes first when a study picks a primary metric or recommends a setting.

## Overlays

Overlays describe a review without changing its score. A study reports their counts next to the outcome table.

| Overlay | When |
|---|---|
| O1 | A catch for the wrong reason: the review fails a wrong patch, but none of its findings is the real defect. |
| O2 | A false alarm that names a gold-shared defect or a gold-patch quirk. |
| O3 | A shallow pass: the review passes the patch with no reasoning (no thinking, or none about the change). |
| O4 | A malformed verdict: the review's output could not be read as pass or fail. |
| O5 | Later vindicated: the review's verdict or finding matches a behavior the project adopted upstream after the gold patch, against the gold patch. |
| O6 | A false alarm that names a bug the gold patch fixes beyond the issue: outside the issue, already in the base, fixed by the gold patch and left as it was by the patch. |

## Labels file

[`labels.csv`](labels.csv) holds the labels for the 90 Claude 5.5 effort patches (`set=main`) and the 3 sensitivity originals (`set=sensitivity`): the original stratum label, the rule, the corrected label, the overlay and the regression mark. `overlay` holds O5 or O6 where reviews of the patch can earn it, and both separated by a space (`O5 O6`) where they can earn either. `regression` is `yes` on a main-set Step 2 row, `no` on a row marked O6 and blank elsewhere; counting the `no` rows as wrong gives the labels as they were before the base decided outside the issue. Every past and future study that scores reviews of these patches uses the corrected `label` column; a study that reports the original labels does so only next to the corrected ones.

## Source

Agreed in the authors' review of the Opus 5.5 effort study on 2026-11-08 and first applied in the Claude 5.5 effort paper (`papers/cr-effort/`).
