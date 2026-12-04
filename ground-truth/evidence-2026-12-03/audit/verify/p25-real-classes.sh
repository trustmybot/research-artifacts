#!/usr/bin/env bash
set -uo pipefail
A=<scratch>/audit
V="$TMPDIR/p25venv"
if [ ! -x "$V/bin/python" ]; then
  "$A/cache/venv/py3.8/bin/python" -m venv "$V"
  "$V/bin/pip" install --quiet --disable-pip-version-check asgiref pytz sqlparse 'SQLAlchemy==1.3.24' 2>&1 | tail -3
fi
ls "$TMPDIR/audit/b8" | grep 13590
for t in 13590-base 13590-gold 13590-P25; do
  [ -d "$TMPDIR/audit/b8/$t" ] || continue
  echo "===== $t"
  PYTHONPATH="$TMPDIR/audit/b8/$t" "$V/bin/python" -W ignore "$A/verify/p25_real_classes.py" 2>&1 | tail -6
done
