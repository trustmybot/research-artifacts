#!/usr/bin/env bash
set -uo pipefail
A=<scratch>/audit
V="$A/cache/venv/py3.7"
if [ ! -x "$V/bin/python" ]; then
  "$A/cache/uvpy/cpython-3.7.9-macos-x86_64-none/bin/python3.7" -m venv "$V"
  "$V/bin/pip" install --quiet --disable-pip-version-check pytz sqlparse jinja2 docutils 2>&1 | tail -2
fi
"$V/bin/python" -V
for t in gold candidate base; do
  echo "===== W24 $t tests"
  (cd "$TMPDIR/audit/b16/W24/$t/tests" && PYTHONPATH="$TMPDIR/audit/b16/W24/$t" "$V/bin/python" -W ignore runtests.py --parallel 1 -v 2 migrations.test_commands_router_consistency migrations.test_commands 2>&1 | grep -E "(\.\.\. (FAIL|ERROR)|^Ran|^OK|^FAILED|AssertionError|Error:)" | head -30)
done
if [ -f "$A/verify/W24_probe.py" ]; then
  for t in gold candidate base; do
    echo "===== W24 $t probe"
    (cd "$TMPDIR/audit/b16/W24/$t/tests" && PYTHONPATH="$TMPDIR/audit/b16/W24/$t:$TMPDIR/audit/b16/W24/$t/tests" "$V/bin/python" -W ignore "$A/verify/W24_probe.py" 2>&1 | tail -40)
  done
fi
