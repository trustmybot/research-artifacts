#!/bin/bash
# Runs the shared django__django-14122 GROUP BY probe (evidence/W50/probe_groupby.py) on gold and the P27 candidate, then diffs them.
W=${W:-$TMPDIR/audit/b10}
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../b10/run_probe.sh" "$HERE/../W50/probe_groupby.py" "$W/trees/P27-gold" "$W/trees/P27-candidate" > "$HERE/probe_groupby.log" 2>&1
python3 -I "$HERE/../b10/split_diff.py" "$HERE/probe_groupby.log" P27-gold P27-candidate
