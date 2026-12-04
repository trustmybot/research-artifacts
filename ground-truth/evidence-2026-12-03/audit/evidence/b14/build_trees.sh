#!/bin/bash
# Usage: bash build_trees.sh  -> builds $TMPDIR/audit/b14/trees/<sheet>-{base,gold,cand} with the SWE-ABS tests applied
A=<scratch>/audit
W="$TMPDIR/audit/b14"
mkdir -p "$W/trees"
python3 -I "$A/evidence/b14/extract_patches.py" "$W/patches"
build() {
  local sheet=$1 sha=$2 kind=$3
  local dest="$W/trees/$sheet-$kind"
  if [ -d "$dest" ]; then echo "exists $dest"; return; fi
  mkdir -p "$dest"
  tar -xzf "$A/cache/django/django-$sha.tar.gz" -C "$dest" --strip-components=1
  if [ "$kind" = gold ]; then
    (cd "$dest" && git apply "$W/patches/$sheet/gold.diff") || echo "GOLD APPLY FAIL $sheet"
  elif [ "$kind" = cand ]; then
    (cd "$dest" && git apply "$W/patches/$sheet/candidate.diff") || echo "CAND APPLY FAIL $sheet"
  fi
  (cd "$dest" && git apply "$W/patches/$sheet/tests.diff") || echo "TESTS APPLY FAIL $sheet $kind"
  echo "built $dest"
}
for kind in base gold cand; do
  build W47 e0442a628eb480eac6a7888aed5a86f83499e299 $kind
  build W30 59ab3fd0e9e606d7f0f7ca26609c06ee679ece97 $kind
  build W21 9ffd4eae2ce7a7100c98f681e2b6ab818df384a4 $kind
  build W32 0b31e024873681e187b574fe1c4afe5e48aeeecf $kind
  build W01 5eb6a2b33d70b9889e1cafa12594ad6f80773d3a $kind
  build W25 37c5b8c07be104fd5288cd87f101e48cb7a40298 $kind
done
