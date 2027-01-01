# cr-context Paper in LaTeX

LaTeX version of [`../paper.md`](../paper.md) in the ACM `acmart` class, `sigconf,nonacm`, with BibTeX and `ACM-Reference-Format`. `../paper.md` is the source of truth: change the text there and carry it over here.

| File | Purpose |
|---|---|
| `main.tex` | The manuscript |
| `references.bib` | The 52 references |
| `figures/*.pdf` | The four figures, converted from `../artifact/figures/*.svg` with `rsvg-convert -f pdf1.5` |
| `check.ts` | Checks the class, citations, graphics, cross-references and internal IDs |

Build with `latexmk main.tex`, or without TeX Live with `tectonic main.tex`. Run `node check.ts` first. The build is 11 pages.

Every artifact link points at the release tag `cr-context-v1.0` of trustmybot/research-artifacts.
