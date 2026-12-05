# cr-effort v2: the Paper With the Cross-Family Extension, in LaTeX

LaTeX source of the v2 paper, *More Effort or a Different Model? How AI Code Reviewers Handle Plausible-but-Wrong Patches*: the cr-effort paper with the cross-family extension (RQ7) added. It uses the ACM `acmart` class, `sigconf` format, with BibTeX and the `ACM-Reference-Format` style (numeric citations, sorted by first author), the layout of ICSE and FSE. The compiled paper is [`../paper.pdf`](../paper.pdf).

Its releases are the `cr-effort-v2.<N>` tags of trustmybot/research-artifacts, starting at `cr-effort-v2.0`; the main paper's releases are the `cr-effort-v1.<N>` tags. Third-pass detail on the main study (full procedure, every test, per-arm tables, spending record) lives in the main paper's [`supplement.md`](../../supplement.md), which this paper links at `cr-effort-v1.4`.

## What This Paper Adds

The main study's text, tables and figures follow the main paper, [`../../latex/main.tex`](../../latex/main.tex) and [`../../paper.md`](../../paper.md), on Ground Truth v1.1. This paper adds:

- The cross-family extension (RQ7): its Method subsection, its Results subsection with Table `tab:families`, and its text in the abstract, introduction, discussion, threats, conclusion, data availability and acknowledgments. Its numbers come from [`../outputs/cross-family.json`](../outputs/cross-family.json), scored on Ground Truth v1.1 like the main study (see [Ground Truth v1.1](#ground-truth-v11)).
- A statement in the abstract, and a citation in the introduction, that the paper extends the main paper's preprint, arXiv:2611.33639 (`shen2026effort`, with the preprint's three authors).
- Wenhui Zhang as third author (fourth in the main paper), and its own title.
- A title, abstract, introduction, discussion and conclusion that cover both reasoning effort and the model family, in plainer wording: *decision* for verdict, *invalid decision* for malformed verdict, *agent tool* or *experiment software* for harness, *pre-merge review* for review gate, *reject* for catch, *spending* for spend, and so on. Code names, file names and URLs are unchanged.
- Figures 1, 3 and 5 with the cross-family extension, drawn by `extension-figures/` (see [Figures](#figures)). The captions of Figures 2, 4, 6 and 7 say why the extension cannot appear in them.
- Every reviewer setting in Tables 3, 5, 6 and 9 (see [Tables](#tables)). The captions of the spending, hypothesis-test and RQ6 tables say why the extension cannot appear in them.

Everything else, from the label method to the RQ1 to RQ6 results, the robustness checks and the threats, is the main paper's text, reworded only where the plainer wording above applies.

## Files

| File | Purpose |
|---|---|
| `main.tex` | The manuscript |
| `references.bib` | References in BibTeX form: the main paper's, plus Cursor's subagent documentation and the main paper's preprint |
| `latexmkrc` | latexmk settings: pdfLaTeX and BibTeX |
| `figures/*.pdf` | Figures 2, 4, 6 and 7, copies of [`../../latex/figures/`](../../latex/figures/); Figures 1, 3 and 5, drawn with the cross-family extension by `extension-figures/` |
| `extension-figures/` | Draws Figures 1, 3 and 5 with the cross-family extension, prints the rows that add every setting to Tables 3, 5, 6 and 9, and prints the numbers of the RQ7 text |
| `check.ts` | Structural check of the class, citations, graphics, cross-references and internal IDs, the same as the main paper's |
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

Tectonic typesets with XeTeX, so line breaks can differ slightly from a pdfLaTeX build. [`../paper.pdf`](../paper.pdf) came from Tectonic 0.17.0: 23 pages, no undefined reference or citation, and no overfull line in the text. The log reports two overfull boxes, of 4.6 pt and 4.2 pt, at `\end{document}`; they hold no text.

## Preprint and Submission Modes

The class options in the first line of `main.tex` set the mode:

| Mode | Options |
|---|---|
| Preprint (current) | `sigconf,nonacm`: no ACM copyright block or conference footer |
| Double-blind submission | `sigconf,review,anonymous`: line numbers, authors hidden |
| Camera-ready | `sigconf`, plus the `\acmConference`, `\acmDOI` and rights commands ACM sends |

For a double-blind submission, also remove the repository links and the Trust My Bot name from the text, or replace them with an anonymized artifact link.

## Figures

Figures 2, 4, 6 and 7 are the main paper's PDFs, unchanged; see the main paper's [`latex/README.md`](../../latex/README.md) for the scripts that draw them. They span both columns (`figure*` at `\textwidth`) so their 11 px labels stay readable, as do Figures 1, 3 and 5.

Figures 1, 3 and 5 (`figures/fig0-reviewer-flowchart.pdf`, `fig1-error-rates.pdf` and `fig5-models-cost-agreement.pdf`) are drawn by `extension-figures/build.ts` with the cross-family extension added, in the paper's terms:

- Figure 1 adds a row for the extension's 990 reviews to each count, and a footer that breaks those counts down by model. Its labels also match the text: "Checked Little or Failed" for "Went Shallow or Failed", "4. Decision Read Strictly" for "4. Strictly Decoded Verdict", "Pass, fail or no decision" for "Pass, fail or no verdict" and "Invalid Decision" for "Malformed Verdict".
- Figure 3 lists the eleven extension settings below the nine main-study settings and adds a third panel, the difference in Youden's J from Opus at medium. The panel subtitles take the numbers of wrong and correct patches from the data, and the script stops if two settings differ in them.
- Figure 5 adds a side panel that places each extension setting by its balanced agreement alone, because Cursor reports no cost.

The other figures cannot include the extension: Cursor reports no thinking tokens (Figure 2) or cost (Figure 4), no recall test was run for its models (Figure 6) and its reviews were not coded for RQ6 (Figure 7).

`extension-figures/inputs.ts` names the six inputs, all released files in this repository: `models.json` and `shallow-pass.json` in `../../claude/5.5/outputs/`, the labels in `../../claude/5.5/data/labels.csv`, the main study's reviews in `../../claude/5.5/haiku-vs-opus/data/reviews.csv`, and the extension's `../outputs/cross-family.json` and `../data/reviews.csv`. A copy of this folder outside the repository, such as an Overleaf project, reads byte-identical copies of them from `extension-figures/data/` instead, under the names in `inputs.ts`. `svg.ts`, `lib.ts` and `stats.ts` are unchanged copies of the main study's `../../claude/5.5/analysis/`. To regenerate, from this folder (needs Node.js 24 and macOS):

```
node extension-figures/build.ts
sh extension-figures/convert.sh
```

`build.ts` writes the SVGs to `extension-figures/svg/`. `convert.sh` converts them to `figures/*.pdf` with macOS's own SVG renderer (AppKit), in the system font like the other figures and with headings at regular weight as `rsvg-convert` draws them.

## Tables

Every reviewer setting appears in the tables whose measures exist for it:

- Table 3 (`tab:results`) adds the eleven extension settings. Cursor reports no cost, tokens or thinking for a subagent, so those cells hold a dash.
- Table 5 (`tab:robust`) adds a lower part with the checks that apply to the extension: its rates under the original labels and its four invalid decisions counted as acceptances.
- Table 6 (`tab:requires`) adds the extension settings and spans both columns to fit their names.
- Table 9 (`tab:families`) lists all nine main-study settings and all eleven extension settings.

`node extension-figures/tables.ts` prints those rows from the inputs, scoring invalid decisions with the corrected labels as the extension's analysis does. Before it prints, it checks that the extension's reviews reproduce every count in `cross-family.json`, that the main study's reviews reproduce every rate in `models.json`, and that the recomputed H1 and H2 p values and Holm decisions match `models.json`; it stops on any difference. Every row it prints appears verbatim in `main.tex`. The other tables cannot include the extension: Cursor reports no cost (Table 1), the hypothesis tests compare efforts within one model (Table 4), the plan deviations belong to the main study's plans (Table 2), and the extension's reviews were not coded for RQ6 (Tables 7 and 8).

`node extension-figures/facts.ts` prints the numbers of the RQ7 text from the same inputs: the counts by family, the comparisons with Opus at medium, the issue-requirement split, the effect of the label correction, the panel of eleven and the setting run in both tools.

## Ground Truth v1.1

Every result is scored on Ground Truth v1.1, the labels released as tag `ground-truth-v1.1` of trustmybot/research-artifacts: 51 wrong and 39 correct patches. Against the original SWE-ABS labels (60 wrong, 30 correct), 23 changed: 16 wrong patches became correct and 7 correct patches became wrong. The main study was rescored on them and released as `cr-effort-v1.4`. The extension's reviews in `../data/reviews.csv` did not change; only their scoring did, in `../outputs/cross-family.json`.

The first release of the extension, at `cr-effort-v1.3`, was scored on an earlier label check (55 wrong, 35 correct). On Ground Truth v1.1, Gemini 4 Neon at high effort still agrees best with the labels (.784) without a resolved margin over Opus at medium, Opus at high in the main study (.768) agrees more than Opus at max effort in the extension (.743), and only Composer 2.5's interval against Opus at medium excludes zero. The correction did not single out the stricter reviewers: of the 23 relabelled patches, it turned 16 of Gemini 4 Neon's decisions into agreements and 17 of Opus's at medium.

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

The main study's links point to tag `cr-effort-v1.4`, with its folder layout `papers/cr-effort/claude/5.5/`; the label rules and labels point to `ground-truth-v1.1`; and the extension's links point to `papers/cr-effort/cross-family/` at `cr-effort-v2.0`, which resolve once that tag exists.
