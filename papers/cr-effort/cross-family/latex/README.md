# cr-effort v2 Paper, in LaTeX

LaTeX source of the v2 paper, *More Effort or a Different Model? How AI Code Reviewers Handle Plausible-but-Wrong Patches*: one study of AI code reviewers run in two agent tools, Claude Code and Cursor, under three research questions (RQ1 Effort, RQ2 Model, RQ3 Why). It uses the ACM `acmart` class, `sigconf` format, with BibTeX and the `ACM-Reference-Format` style (numeric citations, sorted by first author), the layout of ICSE and FSE. The compiled paper is [`../paper.pdf`](../paper.pdf).

Its releases are the `cr-effort-v2.<N>` tags of trustmybot/research-artifacts, starting at `cr-effort-v2.0`; the v1 paper's releases are the `cr-effort-v1.<N>` tags. Third-pass detail on the Claude Code reviews (full procedure, every test, per-arm tables, spending record) lives in [`supplement.md`](../../supplement.md), which this paper links at `cr-effort-v2.3`, the release whose supplement adds Section J: the full issue-requirement and findings tables (Tables S27 and S28) and the robustness, recall, findings and audit detail that the paper's results cite.

## How It Relates to the v1 Paper

The Claude Code results follow the v1 paper, [`../../latex/main.tex`](../../latex/main.tex) and [`../../paper.md`](../../paper.md), on Ground Truth v1.1, regrouped and shortened: the v1 paper's RQ1 to RQ3 become RQ1, its RQ5 joins the Cursor reviews in RQ2, and its RQ4 and RQ6 become RQ3. Tables and figures that the shorter text no longer needs are in the supplement or the released outputs. Beyond the v1 paper, this paper has:

- The Cursor reviews: their reviewers beside Claude Code's in Method, their own paragraph in Deviations, their rows in every table and figure that has a measure for them, and their results in RQ2 and RQ3. Their numbers come from [`../outputs/cross-family.json`](../outputs/cross-family.json), scored on Ground Truth v1.1 like the Claude Code reviews (see [Ground Truth v1.1](#ground-truth-v11)).
- The findings coding of the 561 Cursor reviews of the wrong patches, by the frozen codebook, prompts and coder models, in [`../findings/`](../findings/); Table 1, Figure `fig:right-reason`, supplement Table S28 and the RQ3 text report it.
- A citation in the introduction of the v1 paper's preprint, arXiv:2611.33639 (`shen2026effort`, with the preprint's three authors), which first reported the Claude Code reviews.
- Wenhui Zhang as third author (fourth in the v1 paper), and its own title.
- Plainer wording: *decision* for verdict, *invalid decision* for malformed verdict, *agent tool* or *experiment software* for harness, *pre-merge review* for review gate, *reject* for catch, *spending* for spend, *miss rate* for false success, *balanced accuracy* for balanced agreement (supplement Table S3, row 20), and so on. Code names, file names and URLs are unchanged.

## Files

| File | Purpose |
|---|---|
| `main.tex` | The manuscript |
| `references.bib` | References in BibTeX form: the v1 paper's, plus Cursor's subagent documentation and the v1 paper's preprint |
| `latexmkrc` | latexmk settings: pdfLaTeX and BibTeX |
| `figures/*.pdf` | The six figures, drawn by `figure-scripts/`: `fig0-reviewer-flowchart.pdf`, `fig1-error-rates.pdf`, `fig6-thinking-tokens.pdf`, `fig2-models-cost.pdf`, `fig5-models-cost-agreement.pdf` and `fig7-right-reason.pdf`. `fig4-recall-split.pdf` is a copy of the v1 paper's figure, which this paper does not include |
| `figure-scripts/` | Draws the six figures, prints the rows of supplement Tables S27 and S28 and of Table 1's last three columns, and prints the numbers of the Cursor text |
| `check.ts` | Structural check of the class, citations, graphics, cross-references and internal IDs, the same as the v1 paper's |
| `main.pdf` | A local build (see [Build](#build)); ignored by git. The committed build is [`../paper.pdf`](../paper.pdf) |

## Build

Locally, with TeX Live (which ships `acmart` and `ACM-Reference-Format.bst`):

```
latexmk main.tex
```

On Overleaf, upload this folder (or link it), set the compiler to pdfLaTeX and the main document to `main.tex`. Overleaf runs BibTeX by itself; BibTeX is fast enough for the free plan's compile timeout, so no prebuilt `.bbl` is committed.

Without TeX Live, [Tectonic](https://tectonic-typesetting.github.io/) builds it too, downloading the packages it needs on first use and running BibTeX by itself:

```
tectonic main.tex
```

Tectonic typesets with XeTeX, so line breaks can differ slightly from a pdfLaTeX build. [`../paper.pdf`](../paper.pdf) came from Tectonic 0.17.0: 12 pages, 10 of text and 2 of acknowledgments and references, no undefined reference or citation, and no overfull line in the text. The log reports two overfull boxes, of 4.6 pt and 4.2 pt, at `\end{document}`; they hold no text.

## Preprint and Submission Modes

The class options in the first line of `main.tex` set the mode:

| Mode | Options |
|---|---|
| Preprint (current) | `sigconf,nonacm`: no ACM copyright block or conference footer |
| Double-blind submission | `sigconf,review,anonymous`: line numbers, authors hidden |
| Camera-ready | `sigconf`, plus the `\acmConference`, `\acmDOI` and rights commands ACM sends |

For a double-blind submission, also remove the repository links and the Trust My Bot name from the text, or replace them with an anonymized artifact link.

## Figures

All six figures span both columns (`figure*` at `\textwidth`) so their 11 px labels stay readable. `figure-scripts/build.ts` draws them with every setting from both tools, in the paper's terms, and labels the two parts "Claude Code" and "Cursor subagents" as the tables do:

- Figure 1 (`figures/fig0-reviewer-flowchart.pdf`) puts the counts in a grid under the four steps, with a row for each Claude model at low, medium and high effort and a row for each of the eleven Cursor settings. Its labels also match the text: "Checked Little or Failed" for "Went Shallow or Failed", "4. Decision Read Strictly" for "4. Strictly Decoded Verdict", "Pass, fail or no decision" for "Pass, fail or no verdict" and "Invalid Decision" for "Malformed Verdict".
- Figure 2 (`fig1-error-rates.pdf`) lists the eleven Cursor settings below the nine Claude Code settings and adds a third panel, the difference in Youden's J from Opus at medium. The panel subtitles take the numbers of wrong and correct patches from the data, and the script stops if two settings differ in them.
- Figure 3 (`fig6-thinking-tokens.pdf`) redraws the v1 paper's thinking-token figure with one row per setting: thinking tokens for the nine Claude Code settings, which Cursor does not report, and turns and tool calls for all twenty, from the two `reviews.csv` files. A bar marks each setting's median.
- Figure 4 (`fig2-models-cost.pdf`) redraws the v1 paper's cost figure the same way: cost per review for the nine Claude Code settings, which Cursor does not report, with the geometric means of `models.json`, and wall time for all twenty, with its median.
- Figure 5 (`fig5-models-cost-agreement.pdf`) adds a side panel that places each Cursor setting by its balanced accuracy alone, because Cursor reports no cost.
- Figure 6 (`fig7-right-reason.pdf`) adds the eleven Cursor settings below the nine Claude Code bars, from the Cursor findings coding in [`../findings/outputs/findings.json`](../findings/outputs/findings.json). Its Claude Code bars equal the v1 paper's Figure 7; its bars are thinner, so that all twenty fit on one page.

The v1 paper's recall-split figure (`figures/fig4-recall-split.pdf`) is not included; no recall test was run for the Cursor models.

`figure-scripts/inputs.ts` names the eight inputs, all released files in this repository: `models.json` and `shallow-pass.json` in `../../claude/5.5/outputs/`, the labels in `../../claude/5.5/data/labels.csv`, the Claude Code reviews in `../../claude/5.5/haiku-vs-opus/data/reviews.csv`, the two findings codings in `../../claude/5.5/findings/outputs/findings.json` and `../findings/outputs/findings.json`, and the Cursor reviews' `../outputs/cross-family.json` and `../data/reviews.csv`. A copy of this folder outside the repository, such as an Overleaf project, reads byte-identical copies of them from `figure-scripts/data/` instead, under the names in `inputs.ts`. `svg.ts`, `lib.ts` and `stats.ts` are unchanged copies of `../../claude/5.5/analysis/`. To regenerate, from this folder (needs Node.js 24 and macOS):

```
node figure-scripts/build.ts
sh figure-scripts/convert.sh
```

`build.ts` writes the SVGs to `figure-scripts/svg/`. `convert.sh` converts them to `figures/*.pdf` with macOS's own SVG renderer (AppKit), in the system font like the other figures and with headings at regular weight as `rsvg-convert` draws them.

## Tables

Every reviewer setting appears in the tables whose measures exist for it:

- Table 1 (`tab:results`) lists all 20 settings. Cursor reports no cost for a subagent, so that cell holds a dash. Its last three columns, the wrong patches missed among the 26 not required by the issue, the wrong patches rejected with the tested defect named, and the acceptances that raised a specific concern yet passed, are the key columns of the v2.2 paper's Tables 3 and 4, whose full form is now supplement Tables S27 and S28.

Table 2 (`tab:hypotheses`) holds the hypothesis tests, which compare efforts within one Claude model, so it has no Cursor rows.

`node figure-scripts/tables.ts` prints rows from the inputs, scoring invalid decisions with the corrected labels as `../analysis/analyze.ts` does. Before it prints, it checks that the Cursor reviews reproduce every count in `cross-family.json`, that the Claude Code reviews reproduce every rate in `models.json`, and that the recomputed H1 and H2 p values and Holm decisions match `models.json`; it stops on any difference. Its rows for the issue-requirement and findings tables, including the nine Claude Code findings rows from `../../claude/5.5/findings/outputs/findings.json`, appear verbatim in supplement Tables S27 and S28, and their key columns in Table 1. Its other rows are those of the v2.1 paper's results, robustness and families tables, which Table 1, the supplement and `cross-family.json` replace here.

`node figure-scripts/facts.ts` prints the numbers of the Cursor text from the same inputs: the counts by family, the comparisons with Opus at medium, the issue-requirement split, the effect of the label correction, the panel of eleven, the setting run in both tools, the work per review behind Figures 3 and 4 (medians of thinking, turns, tool calls and wall time by setting), and the findings coding of the Cursor reviews: the named shares by family, what the rejections beyond Opus at medium named, the acceptances, the coders' agreement and the adjudication.

## Ground Truth v1.1

Every result is scored on Ground Truth v1.1, the labels released as tag `ground-truth-v1.1` of trustmybot/research-artifacts: 51 wrong and 39 correct patches. Against the original SWE-ABS labels (60 wrong, 30 correct), 23 changed: 16 wrong patches became correct and 7 correct patches became wrong. The Claude Code reviews were rescored on them and released as `cr-effort-v1.4`. The Cursor reviews in `../data/reviews.csv` did not change; only their scoring did, in `../outputs/cross-family.json`.

The first release of the Cursor reviews, at `cr-effort-v1.3`, was scored on an earlier label check (55 wrong, 35 correct). On Ground Truth v1.1, Gemini 4 Neon at high effort still agrees best with the labels (.784) without a resolved margin over Opus at medium, Opus at high in Claude Code (.768) agrees more than Opus at max effort in Cursor (.743), and only Composer 2.5's interval against Opus at medium excludes zero. The correction did not single out the stricter reviewers: of the 23 relabelled patches, it turned 16 of Gemini 4 Neon's decisions into agreements and 17 of Opus's at medium.

## Check

```
node check.ts
```

It exits 1 when:

- `main.tex` does not use `acmart` with `\bibliographystyle{ACM-Reference-Format}` and `\bibliography{references}`, or still uses a biblatex command;
- a citation key is missing from `references.bib`, or a bib entry is never cited;
- a bib entry uses a biblatex-only field such as `date` or `journaltitle`;
- an `\includegraphics` file is missing, or a `\ref` points to an undefined label;
- an internal study ID appears in the text outside a repository path or link.

It does not compile the document; the LaTeX build does.

## Links

Every link to the data points to tag `cr-effort-v2.3`: the data's at `papers/cr-effort/` and the supplement's at `papers/cr-effort/supplement.md`; they resolve once that tag exists. The label rules and labels point to `ground-truth-v1.1`.
