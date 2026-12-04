#!/bin/bash
# Runs probe_groupby.py on the base, gold and W50/P27 candidate trees of django__django-14122.
W=${W:-$TMPDIR/audit/b10}
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../b10/run_probe.sh" "$HERE/probe_groupby.py" "$W/trees/W50-base" "$W/trees/W50-gold" "$W/trees/W50-candidate" "$W/trees/P27-candidate"
