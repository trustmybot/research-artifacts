#!/usr/bin/env bash
cd <research>/.claude/worktrees/ground-truth-v1 || exit 9
git log --oneline -1
! git grep -n -I -E '(^|[^A-Za-z0-9])L[1-7]([^0-9A-Za-z]|$)' -- . ':!osf'; echo "1 -> $?"
test -z "$(git diff --name-only f75b786 -- osf papers)"; echo "2 -> $?"
test "$(shasum -a 256 < labels.csv | cut -c1-64)" = "79ad62e795ffa25c4d0db6ddbd221cb9d4aeb077d0603d1e4fc58424c5b221ca"; echo "3 -> $? (expect 1 now)"
test "$(awk -F'|' 'NF==11 && $2 ~ /^ [PW][0-9]+ $/ {i=$3; gsub(/[ `]/,"",i); a=$4; gsub(/[ `]/,"",a); l=$5; sub(/^ (\*\*)?/,"",l); sub(/[* ].*/,"",l); r=$6; gsub(/^ | $/,"",r); print i","a","r","l}' GROUND-TRUTH.md | sort | shasum)" = "$(awk -F, '$1=="main"{print $2","$3","$6","$7}' labels.csv | sort | shasum)"; echo "4 -> $?"
test "$(awk -F'|' 'NF==8 && $2 ~ /^ [PW][0-9]+ $/' GROUND-TRUTH.md | wc -l | tr -d ' ')" = 15; echo "5 -> $? (expect 1 now)"
! grep -n -E '^\| [PW][0-9]+ \|.*\|[[:space:]]*\|[[:space:]]*$|reviewers reproduced the defect' GROUND-TRUTH.md > /dev/null; echo "6 -> $? (expect 1 now)"
! git grep -n -E '56 wrong|34 correct|wrong: 56' -- . ':!osf' ':!papers' > /dev/null; echo "7 -> $? (expect 1 now)"
test -z "$(awk -F'|' 'NF==11 && $2 ~ /^ [PW][0-9]+ $/ {l=($5 ~ /^ (\*\*)?correct/) ? "pass" : "fail"; n=split($8, p, "/"); for (k=1; k<=n; k++) {v=p[k]; m=(v ~ /✓/); gsub(/[^a-z]/, "", v); if ((v==l) != m) print $2 p[k]}}' GROUND-TRUTH.md)"; echo "8 -> $?"
awk -F'|' 'NF==11 && $2 ~ /^ [PW][0-9]+ $/ {n=split($8, p, "/"); for (k=1; k<=n; k++) {v=p[k]; gsub(/[^a-z]/, "", v); print n, v}}' GROUND-TRUTH.md | sort | uniq -c
