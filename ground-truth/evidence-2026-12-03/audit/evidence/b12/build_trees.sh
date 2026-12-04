#!/bin/bash
# Usage: build_trees.sh  -> builds $TMPDIR/audit/b12/trees/<name> (base / gold / candidate, each with the SWE-ABS tests applied)
A=<scratch>/audit
W="$TMPDIR/audit/b12"
mkdir -p "$W/trees"
/usr/bin/python3 -I "$A/evidence/b12/extract_patches.py" "$W/patches" || exit 1
build() {
  local name=$1 sha=$2 sheet=$3 kind=$4
  local dest="$W/trees/$name"
  if [ -d "$dest" ]; then echo "exists $dest"; return; fi
  mkdir -p "$dest"
  tar -xzf "$A/cache/django/django-$sha.tar.gz" -C "$dest" --strip-components=1
  if [ "$kind" != base ]; then
    (cd "$dest" && git apply --verbose "$W/patches/$sheet/$kind.diff" 2>&1 | tail -3)
  fi
  (cd "$dest" && git apply "$W/patches/$sheet/tests.diff" && echo "tests applied")
  echo "built $dest"
}
S14999=a754b82dac511475b6276039471ccd17cc64aeb8
S15128=cb383753c0e0eb52306e1024d32a782549c27e61
S15161=96e7ff5e9ff6362d9a886545869ce4496ca4b0fb
S15268=0ab58c120939093fea90822f376e1866fc714d1f
build 14999-base $S14999 P03 base
build 14999-gold $S14999 P03 gold
build 14999-P03 $S14999 P03 candidate
build 14999-W02 $S14999 W02 candidate
build 15128-base $S15128 W08 base
build 15128-gold $S15128 W08 gold
build 15128-W08 $S15128 W08 candidate
build 15161-base $S15161 W20 base
build 15161-gold $S15161 W20 gold
build 15161-W20 $S15161 W20 candidate
build 15268-base $S15268 P08 base
build 15268-gold $S15268 P08 gold
build 15268-P08 $S15268 P08 candidate
