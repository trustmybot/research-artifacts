#!/bin/bash
# W28 (django__django-13590): SWE-ABS tests on a copy of the unchanged base tree, and on the gold tree as control.
# Usage: bash run.sh   (writes build.log, base.log and gold.log next to this file; SQLite, runtests.py, tree on PYTHONPATH)
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC=<tmp>/audit/b8/13590-base
GOLD=<tmp>/audit/b8/13590-gold
ABS=<tmp>/audit/b8/pk13590/W28/abs_test_patch.txt
PY=<scratch>/audit/cache/venv/py3.8/bin/python
BASE=$TMPDIR/base-runs/W28/base
rm -rf "$BASE"; mkdir -p "$BASE"
{
if [ -d "$SRC" ]; then cp -R "$SRC/." "$BASE/"; echo "### base copied from $SRC"
else tar -xzf "$SRC" -C "$BASE" --strip-components=1; echo "### base extracted from $SRC"; fi
find "$BASE" -name __pycache__ -type d -prune -exec rm -rf {} +
FILES=$(grep -E '^\+\+\+ b/' "$ABS" | sed 's|^+++ b/||')
need=0
for f in $FILES; do cmp -s "$BASE/$f" "$GOLD/$f" || need=1; done
if [ $need = 1 ]; then
  (cd "$BASE" && patch -p1 --no-backup-if-mismatch < "$ABS") && echo "### applied SWE-ABS test patch $ABS" || echo "### SWE-ABS TEST PATCH FAILED TO APPLY"
else echo "### SWE-ABS test patch already present in the base source tree"; fi
for f in $FILES; do cmp -s "$BASE/$f" "$GOLD/$f" && echo "### test file same as gold: $f" || echo "### TEST FILE DIFFERS FROM GOLD: $f"; done
echo "### non-test differences base copy vs source:"; [ -d "$SRC" ] && diff -rq -x __pycache__ "$SRC" "$BASE" | head
} > "$HERE/build.log" 2>&1
run() {
  cd "$1/tests" || return 2
  echo "### tree=$1 labels=expressions.test_namedtuple_lookups queries.tests queries.test_query"
  PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$1" "$PY" -W ignore runtests.py --parallel 1 -v 2 expressions.test_namedtuple_lookups queries.tests queries.test_query 2>&1
  echo "### exit=$?"
}
(run "$BASE") > "$HERE/base.log"
(run "$GOLD") > "$HERE/gold.log"
