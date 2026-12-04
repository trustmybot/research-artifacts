#!/bin/bash
# Usage: bash run-14376.sh   (re-builds gold, P20 and W12 trees of django__django-14376 and runs tests + probe)
source "$(dirname "$0")/common.sh"
SHA=d06c5b358149c02a62da8a5469264d05f29ac659
PK=$WORK/pk
T=$WORK/t14376
TESTFILES="tests/dbshell/test_mysql.py"
extract_packet <private-packets>/correct/packets/C20.md $PK/P20
extract_packet <private-packets>/findings/gold/django__django-14376.20250522_tools_claude-4-opus.json $PK/W12

build_with_tests() {
  local dest=$1 patchfile=$2
  build_tree $SHA $dest $patchfile
  mkdir -p $T/base && [ -d $T/base/django ] || tar -xzf "$AUDIT/cache/django/django-$SHA.tar.gz" -C $T/base --strip-components=1
  for f in $TESTFILES; do cp $T/base/$f $dest/$f; done
  (cd $dest && patch -p1 --no-backup-if-mismatch -s < $PK/P20/abs_test_patch.txt)
}

build_with_tests $T/gold $PK/P20/gold_patch.txt
build_with_tests $T/P20 $PK/P20/candidate_patch.txt
build_with_tests $T/W12 $PK/W12/candidate_patch.txt

for tree in gold P20 W12; do
  echo "===== SWE-ABS dbshell.test_mysql on $tree"
  run_django_tests $T/$tree dbshell.test_mysql | grep -E "\.\.\. |^Ran|^OK|^FAILED|Error|assert" | sed 's/^/  /'
done
for tree in gold P20 W12; do
  echo "===== probe on $tree"
  run_probe $T/$tree "$HERE/probe_14376.py"
done
