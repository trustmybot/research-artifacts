#!/bin/bash
# Usage: run_abs.sh <sheet> <test labels...>
# Runs the labels on the gold and candidate trees of <sheet> (built by build_trees.sh under $W).
W=${W:-$TMPDIR/audit/b10}
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
S="$1"; shift
for k in gold candidate; do bash "$HERE/run_tests.sh" "$W/trees/$S-$k" "$@"; done
