#!/bin/bash
# usage: mkbase.sh <gold_tree> <gold_diff> <dest>  copies gold's django/ into dest and reverse-applies the gold diff
set -e
gold=$1; diff=$2; dest=$3
mkdir -p "$dest"
cp -R "$gold/django" "$dest/django"
cd "$dest" && patch -R -p1 --no-backup-if-mismatch -s < "$diff"
echo "base built at $dest"
