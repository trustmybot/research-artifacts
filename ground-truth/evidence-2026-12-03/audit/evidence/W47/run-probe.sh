#!/bin/bash
# Renders the admin form's radio choices for parent with empty_label None / "" / custom set in formfield_for_foreignkey (the issue's own path), on gold and candidate.
A=<scratch>/audit
for k in gold cand; do
  /bin/cp -f "$A/evidence/W47/test_b14_probe.py" "$TMPDIR/audit/b14/trees/W47-$k/tests/admin_widgets/test_b14_probe.py"
  bash "$A/evidence/b14/run-tests.sh" W47 $k admin_widgets.test_b14_probe 2>&1 | grep -E "###|PROBE|OK|FAIL|Error"
done
