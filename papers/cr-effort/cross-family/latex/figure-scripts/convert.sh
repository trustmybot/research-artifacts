#!/bin/sh
# Convert svg/*.svg to ../figures/*.pdf with macOS's SVG renderer, in the system font and with headings at
# regular weight, as rsvg-convert drew the paper's other figures.
set -e
cd "$(dirname "$0")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
for svg in svg/*.svg; do
  base="$(basename "$svg" .svg)"
  sed -E "s/font-family=\"system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif\"/font-family=\"System Font, system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif\"/; s/ font-weight=\"600\"//g" "$svg" > "$tmp/$base.svg"
  swift svg2pdf.swift "$tmp/$base.svg" "../figures/$base.pdf"
  echo "../figures/$base.pdf"
done
