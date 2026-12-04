#!/bin/bash
HERE=$(cd "$(dirname "$0")" && pwd)
B=${B:-$TMPDIR/audit/b3}
for t in gold W57; do
  echo "=== tree $t"
  PYTHONPATH=$B/trees/11848/$t $B/venv38/bin/python "$HERE/probe_parse_http_date.py"
done
