#!/bin/bash
A=<scratch>/audit
export B=$TMPDIR/verify/b3
rm -rf "$B"
bash $A/evidence/P30/rebuild.sh > $A/verify/P30.txt 2>&1; echo "P30 exit $?"
bash $A/evidence/W14/rebuild.sh > $A/verify/W14.txt 2>&1; echo "W14 exit $?"
grep -n "PATCH FAIL\|TESTPATCH FAIL" $A/verify/P30.txt $A/verify/W14.txt
sed -n '/=== tree/,$p' $A/verify/P30.txt | grep -n "=== tree\|combined\|LocalFlag.A|B\|flags=re.I"
sed -n '/=== probe tree/,$p' $A/verify/W14.txt | grep -n "===\|^-- \|delete():\|after:\|^Ran\|^OK\|FAILED\|^ERROR\|^FAIL\|\.\.\. "
