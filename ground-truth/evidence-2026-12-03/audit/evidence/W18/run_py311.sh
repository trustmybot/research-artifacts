#!/bin/bash
# Same enum-serializer probe as evidence/P30, but under Python 3.11, where a combined
# Flag value has a name such as 'DOTALL|MULTILINE' instead of None.
# Pure-Python deps (asgiref, pytz, sqlparse) are borrowed from the 3.8 venv's site-packages.
B=${B:-$TMPDIR/audit/b3}
PROBE=$(cd "$(dirname "$0")/../P30" && pwd)/probe_enum_serializer.py
SP=$B/venv38/lib/python3.8/site-packages
for t in gold W18; do
  echo "=== tree $t (python3.11)"
  PYTHONPATH=$B/trees/11815/$t:$SP "$HOME/.local/bin/python3.11" "$PROBE"
done
