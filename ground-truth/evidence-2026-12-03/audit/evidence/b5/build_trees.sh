#!/bin/bash
# Usage: build_trees.sh <workdir>; builds <workdir>/trees/<sheet>-{base,gold,candidate}
set -e
W="$1"
C=<scratch>/audit/cache/django
build() {
  local sheet=$1 sha=$2 kind=$3
  local dest="$W/trees/$sheet-$kind"
  if [ -d "$dest" ]; then echo "exists $dest"; return; fi
  mkdir -p "$dest"
  tar -xzf "$C/django-$sha.tar.gz" -C "$dest" --strip-components=1
  if [ "$kind" != base ]; then
    (cd "$dest" && git apply --verbose "$W/patches/$sheet/$kind.diff" 2>&1 | tail -3)
  fi
  (cd "$dest" && git apply "$W/patches/$sheet/tests.diff")
  echo "built $dest"
}
for k in base gold candidate; do
  build W33 447980e72ac01da1594dd3373a03ba40b7ee6f80 $k
  build W07 18759b2209ff556aed7f20d83cbf23e3d234e41c $k
  build W58 f2051eb8a7febdaaa43bd33bf5a6108c5f428e59 $k
  build W36 22a59c01c00cf9fbefaee0e8e67fab82bbaf1fd2 $k
  build P07 78ad4b4b0201003792bfdbf1a7781cbc9ee03539 $k
done
