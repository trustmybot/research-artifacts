#!/bin/bash
# One-command re-run of the W26 proven-cost input: cost_reversed.py on the gold and W26 candidate trees of django__django-14089.
# Trees come from evidence/b10/build_trees.sh (W defaults to $TMPDIR/audit/b10).
W=${W:-$TMPDIR/audit/b10}
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../b10/run_probe.sh" "$HERE/cost_reversed.py" "$W/trees/W26-gold" "$W/trees/W26-candidate"
