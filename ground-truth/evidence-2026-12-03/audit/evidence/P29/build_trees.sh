#!/bin/bash
# Usage: build_trees.sh <workdir> ; builds <workdir>/trees/<name> from tarballs and patches
set -e
W="$1"
cd "$W"
build() {
  local name=$1 sha=$2 sheet=$3 kind=$4
  local dest="trees/$name"
  if [ -d "$dest" ]; then echo "exists $dest"; return; fi
  mkdir -p "$dest"
  tar -xzf "django-$sha.tar.gz" -C "$dest" --strip-components=1
  if [ "$kind" != base ]; then
    (cd "$dest" && git apply --verbose "$W/patches/$sheet/$kind.diff" 2>&1 | tail -3)
  fi
  (cd "$dest" && git apply "$W/patches/$sheet/tests.diff")
  echo "built $dest"
}
S11206=571ab44e8a8936014c22e7eebe4948d9611fd7ce
S11239=d87bd29c4f8dfcdf3f4a4eb8340e6770a2416fe3
S11265=21aa2a5e785eef1f47beb1c3760fdd7d8915ae09
S11276=28d5262fa3315690395f04e3619ed554dbaf725b
build 11206-base $S11206 P29 base
build 11206-gold $S11206 P29 gold
build 11206-P29 $S11206 P29 candidate
build 11239-base $S11239 P15 base
build 11239-gold $S11239 P15 gold
build 11239-P15 $S11239 P15 candidate
build 11239-W46 $S11239 W46 candidate
build 11265-base $S11265 P28 base
build 11265-gold $S11265 P28 gold
build 11265-P28 $S11265 P28 candidate
build 11265-W31 $S11265 W31 candidate
build 11276-base $S11276 W13 base
build 11276-gold $S11276 W13 gold
build 11276-W13 $S11276 W13 candidate
