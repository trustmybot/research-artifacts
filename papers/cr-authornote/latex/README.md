# cr-authornote Paper in LaTeX

LaTeX version of `../paper.md`, in the ACM `acmart` class (`sigconf`, with `nonacm` until a venue is chosen) and BibTeX with `ACM-Reference-Format`. Third-pass detail lives in `../supplement.md`, which the paper cites by section and table. The build is committed as `../paper.pdf`.

`../paper.md` stays the source of truth until the authors decide to switch to LaTeX. Make text changes in `paper.md` and carry them over here. The reference numbers in `paper.md` follow the order of the compiled list; after a change to the citations, copy them from the PDF.

## Files

| File | Purpose |
|---|---|
| `main.tex` | The manuscript |
| `references.bib` | References in BibTeX fields (`journal`, `year`, `eprint` with `archivePrefix`), not biblatex ones |
| `latexmkrc` | latexmk settings: pdfLaTeX and BibTeX |
| `figures/*.pdf` | Figures 1 to 4, converted from `../artifact/figures/*.svg` |
| `figures.ts` | Converts the SVG figures to PDF |
| `check.ts` | Structural check (see below) |

`main.tex` compiles with Tectonic (`tectonic --keep-logs --keep-intermediates main.tex`) to 8 pages, with no undefined citation or reference. BibTeX warns only about missing page numbers, publishers and addresses.

## Build

Locally, with TeX Live (`acmart` ships with it):

```
latexmk main.tex
```

On Overleaf, upload this folder (or link it), set the compiler to pdfLaTeX and the main document to `main.tex`. BibTeX is fast, so no prebuilt `.bbl` is needed. For an arXiv upload, include the generated `main.bbl`.

## Figures

The figures are drawn as SVG by `../artifact/analysis/figures.ts`. To regenerate the PDFs after the SVGs change, run from this folder (needs Node.js 24 and `rsvg-convert`, for example `brew install librsvg`):

```
node figures.ts
```

The figures are wide, so they sit in `figure*` floats across both columns.

## Check

```
node check.ts
```

It exits 1 when the class is not `acmart` with `sigconf`, the bibliography style is not `ACM-Reference-Format`, a biblatex command (`\parencite`, `\textcite`, `\autocite`, `\printbibliography`, `\addbibresource`) or biblatex field (`journaltitle`, `date`, `eprinttype`, `titleaddon`) is left, an internal study or arm ID appears outside `\code`, `\url` or `\href`, a citation key is missing from `references.bib`, an `\includegraphics` file is missing, or a `\ref` points to an undefined label. It does not compile the document.

