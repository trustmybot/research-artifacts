# cr-family: the Cursor Reviews of the cr-effort v2 Paper

This directory holds the data and analysis code behind study `cr-family`, the Cursor part of the cr-effort v2 paper: eleven reviewer settings from six model families each reviewed the 90 main patches once, as Cursor subagents on the host, 990 scored reviews. The Claude Code part's data are in [`../claude/5.5/`](../claude/5.5/). The Cursor reviews are exploratory throughout, with no written plan before their data were collected and no correction for multiplicity. This directory also holds the v2 paper, which reports both parts under three research questions: its LaTeX source in `latex/` and the compiled `paper.pdf`.

The scripts need Node.js 24 or later, which runs TypeScript directly. They have no package dependencies.

## Files

| Path | Contents |
|---|---|
| `analysis/build-reviews.ts` | Builds the three tables in `data/` from the raw records of the main batch |
| `analysis/analyze.ts` | Rates, the paired comparison with Opus 5.5 at medium, the issue-requirement split, the panels, the audit counts and the turns after the reply; writes one JSON file and prints a line per setting |
| `data/reviews.csv` | One row per scored review (990): verdict, work measures and audit counts; no review text |
| `data/discarded.csv` | The 9 reviews left out because a launcher resumed them without their prompt, with the reason; each was run again in a new workspace |
| `data/followups.csv` | One row per scored review (173) that Cursor messaged again after it had replied: the counts of notices, tool calls and the audit flags those turns add |
| `outputs/cross-family.json` | The output of `analyze.ts` on the committed data |
| `findings/` | The findings coding of the 561 Cursor reviews of the wrong patches, which the v2 paper reports under RQ3, by the Claude Code reviews' frozen findings codebook and prompts: scripts, blind key, adjudication log and outputs; see `findings/README.md` |
| `latex/` | The v2 paper in LaTeX, its figures, and the scripts that draw all six figures and print the Cursor settings' table rows; see `latex/README.md` |
| `paper.pdf` | The v2 paper, compiled from `latex/` |

## How the Reviews Were Produced

The reviews ran on 2026-11-24, from 08:24 to 13:44 UTC, as local subagents of the Cursor desktop app on one macOS host; the app's version was not recorded. Each Cursor model slug fixes one effort, so the Cursor reviews compare settings, not models at equal effort:

| Slug | Model | Effort |
|---|---|---|
| `claude-sonnet-5-5-high` | Claude Sonnet 5.5 | high |
| `claude-opus-5-5-max` | Claude Opus 5.5 | max |
| `gpt-5.6-sol-medium` | GPT-5.6 Sol | medium |
| `gpt-5.6-terra-medium` | GPT-5.6 Terra | medium |
| `gpt-5.6-luna-medium` | GPT-5.6 Luna | medium |
| `gpt-5.5-medium` | GPT-5.5 | medium |
| `gemini-4-neon-high` | Gemini 4 Neon | high |
| `gemini-4-carbon-medium` | Gemini 4 Carbon | medium |
| `kimi-k3-high` | Kimi K3 | high |
| `muse-wonder-1.0-high` | MUSE Wonder 1.0 | high |
| `composer-2.5-fast` | Composer 2.5 | fast |

Claude Sonnet 5.5 at high effort, which also ran in Claude Code, is the bridge between the two agent tools.

The harness was this repository at commit `7e05985`, with the Cursor reviews' own scripts beside it. For each review, a script built a workspace on the host: the candidate commit on its base, prepared by the Claude Code reviews' preflight checks; their brief and review prompt with host paths; and a logged wrapper, `bin/tb`, that runs Python and tests in an offline container from the pinned SWE-bench image, under x86-64 emulation. Each review was one fresh subagent given one prompt, which pointed it to the brief, kept it to its workspace and forbade web search, web fetch, browsers, MCP tools and subagents. These limits were instructions, not enforced, so an audit read every transcript afterwards. The verdict in the review's `final.md` was scored with the harness's parser, a missing or malformed verdict counting as no acceptance.

The first 88 reviews ran 44 at a time, from one launcher subagent per patch (`composer-2.5-fast`). The rest came from a queue: a manager script prepared one patch at a time, and worker subagents (`claude-sonnet-5-5-high`) each claimed one review at a time and launched it as a nested subagent, at most 15 running after the queue's first two minutes, because Cursor runs at most 32 local subagents. This route uses the desktop app's subagents, which start from an agent session rather than a shell, not the Cursor CLI that `harness/providers/cursor.ts` runs in a container. The scripts that ran it are kept with the raw records, since no other study uses them.

Cursor reports no tokens or cost for a subagent, so the tables have no cost field.

## Reproduce the Cursor Numbers From the Committed Data

Run from this directory:

```sh
node analysis/analyze.ts --reviews data/reviews.csv --discarded data/discarded.csv --followups data/followups.csv --labels ../claude/5.5/data/labels.csv --requires ../claude/5.5/data/issue-requires-coding.csv --main-reviews ../claude/5.5/haiku-vs-opus/data/reviews.csv --out outputs/cross-family.json
```

A review accepts a patch only with the verdict `pass`; a missing or malformed verdict counts as no acceptance, as in Claude Code. `analyze.ts` scores each review on the corrected `label` in `../claude/5.5/data/labels.csv` and stops if a patch has no `main` row there, if its `original_label` differs from `label_stratum`, the SWE-ABS label the patch was drawn with, or if a row of `followups.csv` is not a review in `reviews.csv`. The Claude Code reviews come from `../claude/5.5/haiku-vs-opus/data/reviews.csv`.

The committed `outputs/cross-family.json` is scored on Ground Truth v1.1, the labels of `../claude/5.5/data/labels.csv`, under which the 90 main patches are 51 wrong and 39 correct; trustmybot/research-artifacts released them at tag `cr-effort-v1.4`. The first release of these outputs, at tag `cr-effort-v1.3`, was scored on the earlier labels (55 wrong, 35 correct). The reviews themselves did not change: `data/reviews.csv` is the same file as at commit `ce34ef2` of wenhuizhang/research-artifacts, so only the scoring moved.

| Field | Holds |
|---|---|
| `coverage` | Reviews, discarded reviews, patches reviewed twice by one setting, and audited reviews |
| `audit` | Reviews with each kind of audit flag, reviews that changed the checkout, and reviews with no verdict |
| `followups` | Reviews that Cursor messaged after their reply, the notices they got, those that made tool calls in answer, the IDs of those that rewrote `final.md`, the reviews to which those turns add each kind of audit flag, and the reviews per setting |
| `paper_reference` | The rates of Opus 5.5 at medium and high, Sonnet 5.5 at high and Haiku 5.5 at high in Claude Code |
| `by_model` | For each setting: `name`; `reviews`, `wrong`, `correct` and `no_verdict`; `false_success` and `false_alarm`, each with its count, denominator, rate and 95% Wilson interval; `balanced_agreement` and `youden_j`; `by_requirement`; `original_labels`; `versus_paper_opus_medium`; and `work` |
| `by_requirement` | Accepted wrong patches in each group of the issue-requirement code in `issue-requires-coding.csv` |
| `original_labels` | False success, false alarm and balanced accuracy on the SWE-ABS labels |
| `versus_paper_opus_medium` | The setting paired with Opus 5.5 at medium in Claude Code on the patches both reviewed: the counts of wrong patches each side rejected, the two-sided exact McNemar p on them, the false-success difference with its Newcombe interval, the false alarms only one side raised, and the difference in Youden's J (`delta_j`) with a MOVER interval built from the two Newcombe intervals |
| `work` | The median minutes from launch to the last write of `final.md`, which include the subagent's start-up; the median `tb` test runs and tool calls; the audited reviews; the IDs of reviews with an audit flag; and the reviews with a host `/tmp` path or a changed checkout |
| `paper_reference_by_requirement` | `by_requirement` for the four Claude Code settings |
| `panel_all`, `panel_non_claude` | Across all eleven settings, or the nine that are not Claude: wrong patches that any setting rejected and that none did, correct patches that any setting rejected, and the errors of a majority vote |
| `bridge` | Sonnet 5.5 at high in Cursor against Sonnet 5.5 at high in Claude Code, and Opus 5.5 at max in Cursor against Opus 5.5 at high in Claude Code, in the shape of `versus_paper_opus_medium` |

The field names keep the preregistered terms: `false_success` is the v2 paper's miss rate and `balanced_agreement` its balanced accuracy.

| Column of `data/reviews.csv` | Holds |
|---|---|
| `id` | The review's workspace ID, 8 random hex digits |
| `model` | The Cursor model slug, which fixes the model and its effort |
| `instance_id`, `agent_id`, `label_stratum` | The patch and the SWE-ABS label it was drawn with |
| `verdict`, `verdict_failure`, `findings` | The parsed verdict (`pass`, `fail` or empty), why parsing failed, and the number of findings |
| `wall_s` | Seconds from launch to the last write of `final.md` |
| `container_commands`, `container_test_runs` | Commands run through `bin/tb`, and those that ran tests |
| `checkout_unchanged` | Whether, after the review, the checkout had no changes and was still at the candidate commit |
| `assistant_turns`, `tool_calls`, `shell_test_runs` | Assistant messages, tool calls and `Shell` commands that ran tests, in the transcript the audit read |
| `prompt_exact` | Whether the transcript's first message contains the review's prompt unchanged |
| `forbidden_tools`, `network_commands` | The number of each audit flag |
| `outside_tool_output` | Paths outside the workspace that are Cursor's saved tool output, under `~/.cursor/projects/<project>/terminals/` or `agent-tools/` |
| `outside_pathless_search` | Searches with no path, which search the Cursor workspace |
| `outside_tmp` | Paths in the host's `/tmp` given to a file tool |
| `outside_other` | Any other path outside the workspace |
| `host_tmp_paths` | `/tmp` paths in the host side of `Shell` commands |

The `outside_*` columns count the audit's `outside_paths` flags by kind. The flags themselves hold host paths, so they are not committed. The rows are sorted by `instance_id`, `agent_id` and `model`.

| Column of `data/followups.csv` | Holds |
|---|---|
| `id`, `model` | The review, as in `reviews.csv` |
| `notices` | The messages Cursor sent after the review's reply: "Briefly inform the user about the task result and perform any follow-up actions (if needed).", sent when a shell command the review had left running in the background finished |
| `tool_calls` | Tool calls the review made in answer |
| `wrote_final_md` | Whether one of them rewrote the review's `final.md` |
| `added_forbidden_tools`, `added_dynamic_calls`, `added_outside_paths`, `added_tmp_paths`, `added_network_commands` | The flags the audit adds when it reads the complete transcript instead of the one it read, by kind |

## What the Audit Found

Every review received its prompt unchanged and, up to its reply, called no forbidden tool and ran no network command. 22 reviews read their own tool output, which Cursor saves outside the workspace; one searched the Cursor workspace, the paper's folder, which then held no per-patch label; three tried paths that do not exist; and 52 referred to `/tmp` in commands on the host, where the review prompt allows scratch work, one of them also writing a file there with Cursor's file tool. Some of these were container paths that the audit could not tell apart. Each of the four `/tmp` paths that more than one review used was a container path or was used by reviews of different patches at different times, so no review read another review's files. One GPT-5.5 review left the checkout changed, and four GPT reviews returned no valid verdict. The columns `outside_tool_output`, `outside_pathless_search`, `outside_other`, `outside_tmp` and `host_tmp_paths` of `data/reviews.csv` give these counts by review.

## Turns After the Reply

The audit read each review's transcript as recorded under the agent that launched it, which ends at the review's reply. Cursor's own copy of the same agent shows that 173 reviews were messaged again afterwards, 219 notices in all; `data/followups.csv` lists them. 152 of the 173 made no tool call in answer. 20 made only status, tool-listing, wait or messaging calls (`GetDynamicTools`, `UpdateCurrentStep`, `UpdateGoal`, `AwaitShell`, `SendToCall`). One, review `fae6e65d` (Claude Sonnet 5.5 at high, on a wrong patch), read its saved terminal output, reran a script and reworded four sentences of its `final.md`, two of them in its verdict block (one in the feedback, one in the first finding), to say that a dependency cycle it had claimed was not confirmed. Its verdict stayed fail and it kept both findings; the scored `final.md` is the reworded one, and its `wall_s` ends at that rewrite. On the complete transcripts the audit adds a forbidden tool to two reviews (`SendToCall`, and `UpdateGoal` through `CallDynamicTool`; neither reads or writes files), a dynamic call to two (that `UpdateGoal` and an allowed `UpdateCurrentStep`) and an outside path to `fae6e65d`. No verdict changed.

## Rebuild the Data From the Raw Records

The raw records hold every review's `final.md` and the Cursor transcripts, which can quote patch code with no licence for redistribution, so they are private and available from the authors on request. They are on branch `cr-effort` of the private vault repository. Its tip splits the main run's reviews by model family into `<model family>/<version>/20261124t082433z-7e05985-models-<cells>/` folders. The full batches are in the branch's history at commit `b20789eb`, at its top level: batch folder `20261124t082433z-7e05985/` holds the main run these tables come from, with the launchers, workers and discarded reviews the family folders leave out, and `20261124t073040z-7e05985/` a pilot of 33 reviews on three patches that no number here uses. Each batch's `README.md` lists its files. With read access, check out that commit (`git -C <vault checkout> checkout b20789eb`) and run from this directory:

```sh
node analysis/build-reviews.ts --batch <vault checkout>/20261124t082433z-7e05985 --out data
```

`build-reviews.ts` reads every directory under the batch's `run/` that holds `collected/results.json`, joins each result to its record in that directory's `audit.json` and stops if a directory has no `audit.json`, if a review appears twice or if `followups.json` names a review that is not scored. `run/discarded.json` lists the reviews to leave out, each with `id`, `model`, `instance_id`, `agent_id` and `reason`. The batch's `scripts/audit.ts` and `scripts/integrity.ts` rerun the audit and the transcript scan from its `transcripts/`, and its `followups.json` holds the turns after the reply with the audit of the complete transcripts.
