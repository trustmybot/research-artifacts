#!/bin/bash
# Usage: bash build_trees.sh   (builds $TMPDIR/audit/b9/trees/<name>; base trees get no patch, all trees get the SWE-ABS tests)
set -e
A=<scratch>/audit
W="$TMPDIR/audit/b9"
mkdir -p "$W/trees"
python3 -I "$A/evidence/b9/extract_patches.py" "$W/patches"
build() {
  local name=$1 sha=$2 sheet=$3 kind=$4
  local dest="$W/trees/$name"
  if [ -d "$dest" ]; then echo "exists $dest"; return; fi
  mkdir -p "$dest"
  tar -xzf "$A/cache/django/django-$sha.tar.gz" -C "$dest" --strip-components=1
  if [ "$kind" != base ]; then
    (cd "$dest" && git apply --verbose "$W/patches/$sheet/$kind.diff" 2>&1 | tail -3)
  fi
  (cd "$dest" && git apply "$W/patches/$sheet/tests.diff")
  echo "built $dest"
}
S13809=bef6f7584280f1cc80e5e2d80b7ad073a93d26ec
S13837=415f50298f97fb17f841a9df38d995ccf347dfcc
S13964=f39634ff229887bf7790c069d0c411b38494ca38
S14053=179ee13eb37348cd87169a198aec18fedccc8668
build 13809-base $S13809 P23 base
build 13809-gold $S13809 P23 gold
build 13809-P23 $S13809 P23 candidate
build 13809-W29 $S13809 W29 candidate
build 13837-base $S13837 W53 base
build 13837-gold $S13837 W53 gold
build 13837-W53 $S13837 W53 candidate
build 13964-base $S13964 W59 base
build 13964-gold $S13964 W59 gold
build 13964-W59 $S13964 W59 candidate
build 14053-base $S14053 P13 base
build 14053-gold $S14053 P13 gold
build 14053-P13 $S14053 P13 candidate
cmp "$W/patches/P23/tests.diff" "$W/patches/W29/tests.diff" && echo "13809 SWE-ABS tests identical for P23 and W29"
