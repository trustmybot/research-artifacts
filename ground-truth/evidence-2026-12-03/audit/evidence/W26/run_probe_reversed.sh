#!/bin/bash
# Runs probe_reversed.py on the gold, W26 candidate and P17 candidate trees of django__django-14089.
W=${W:-$TMPDIR/audit/b10}
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../b10/run_probe.sh" "$HERE/probe_reversed.py" "$W/trees/W26-gold" "$W/trees/W26-candidate" "$W/trees/P17-candidate"
