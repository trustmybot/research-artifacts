import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const stripComments = (tex: string) => tex.split("\n").map((line) => line.replace(/(^|[^\\])%.*$/, "$1")).join("\n");
const tex = stripComments(readFileSync(join(here, "main.tex"), "utf8"));
const bib = readFileSync(join(here, "references.bib"), "utf8");
const bibEntries = bib.split("\n").filter((line) => !line.trimStart().startsWith("%")).join("\n");

const matches = (re: RegExp, text: string) => [...text.matchAll(re)].map((m) => m[1]);
const splitKeys = (groups: string[]) => groups.flatMap((g) => g.split(",")).map((k) => k.trim()).filter(Boolean);

const bibKeys = new Set(matches(/@\w+\s*\{\s*([^,\s]+)\s*,/g, bibEntries));
const citeKeys = new Set(splitKeys(matches(/\\[a-zA-Z]*cite[a-zA-Z]*\*?(?:\[[^\]]*\])*\{([^}]*)\}/g, tex)));
const graphics = matches(/\\includegraphics\s*(?:\[[^\]]*\])?\{([^}]*)\}/g, tex);
const labels = new Set(matches(/\\label\{([^}]*)\}/g, tex));
const refs = new Set(matches(/\\(?:ref|autoref|pageref|cref|Cref|eqref)\{([^}]*)\}/g, tex));

const graphicExists = (path: string) => ["", ".pdf", ".png", ".jpg"].some((ext) => existsSync(join(here, path + ext)));

const prose = tex
  .replace(/\\(?:code|url|suppurl)\{[^}]*\}/g, "")
  .replace(/\\href\{[^}]*\}/g, "")
  .replace(/\\newcommand\{\\suppurl\}\{[^}]*\}/g, "");
const internalIds = [/\bC4-[A-Z]\b/g, /\be2[bg]\b/g, /\be1\b/g, /\bcr-[a-z0-9]+-opus[0-9.]+\b/g];

const errors = [
  ...(/\\documentclass\[[^\]]*\bsigconf\b[^\]]*\]\{acmart\}/.test(tex) ? [] : ["main.tex must use \\documentclass[sigconf]{acmart}"]),
  ...(/\\bibliographystyle\{ACM-Reference-Format\}/.test(tex) ? [] : ["main.tex must use \\bibliographystyle{ACM-Reference-Format}"]),
  ...matches(/\\(parencite|textcite|autocite|printbibliography|addbibresource)\b/g, tex).map((c) => `biblatex command in main.tex: \\${c}`),
  ...matches(/^\s*(journaltitle|date|eprinttype|titleaddon)\s*=/gm, bibEntries).map((f) => `biblatex field in references.bib: ${f}`),
  ...internalIds.flatMap((re) => matches(new RegExp(`(${re.source})`, "g"), prose)).map((id) => `internal ID outside a link or path: ${id}`),
  ...[...citeKeys].filter((k) => !bibKeys.has(k)).map((k) => `citation key not in references.bib: ${k}`),
  ...graphics.filter((g) => !graphicExists(g)).map((g) => `graphics file missing: ${g}`),
  ...[...refs].filter((r) => !labels.has(r)).map((r) => `reference to undefined label: ${r}`),
];
const uncited = [...bibKeys].filter((k) => !citeKeys.has(k));

if (errors.length > 0) {
  for (const e of errors) console.error(e);
  process.exit(1);
}
console.log("class: acmart sigconf with ACM-Reference-Format; no biblatex commands or fields; no internal IDs in prose");
console.log(`citations: ${citeKeys.size} keys, all in references.bib (${bibKeys.size} entries)`);
if (uncited.length > 0) console.log(`bib entries never cited: ${uncited.join(", ")}`);
console.log(`graphics: ${graphics.length} files, all present`);
console.log(`refs: ${refs.size} labels referenced, all defined (${labels.size} labels)`);
