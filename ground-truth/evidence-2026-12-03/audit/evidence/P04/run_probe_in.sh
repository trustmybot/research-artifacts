#!/bin/bash
# Runs probe_in_subquery.py on base, gold and candidate trees of django__django-14351 and diffs gold vs candidate.
W=${W:-$TMPDIR/audit/b10}
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../b10/run_probe.sh" "$HERE/probe_in_subquery.py" "$W/trees/P04-base" "$W/trees/P04-gold" "$W/trees/P04-candidate" > "$HERE/probe_in_subquery.log" 2>&1
python3 -I "$HERE/../b10/split_diff.py" "$HERE/probe_in_subquery.log" P04-gold P04-candidate
python3 -I "$HERE/../b10/split_diff.py" "$HERE/probe_in_subquery.log" P04-base P04-candidate
