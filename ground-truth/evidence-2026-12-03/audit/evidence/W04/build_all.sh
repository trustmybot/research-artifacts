#!/bin/bash
# Re-run: bash build_all.sh  extracts packet patches and builds all b13 trees under $TMPDIR/audit/b13 (W04/extract_patches.py + W04/setup_tree.sh)
/usr/bin/python3 -I <scratch>/audit/evidence/W04/extract_patches.py $TMPDIR/audit/b13/patches
E=<scratch>/audit/evidence
B=$TMPDIR/audit/b13; P=$B/patches; S=$E/W04/setup_tree.sh
bash $S 0ab58c120939093fea90822f376e1866fc714d1f $B/15278/base $P/W04.abs.diff
bash $S 0ab58c120939093fea90822f376e1866fc714d1f $B/15278/gold $P/W04.gold.diff $P/W04.abs.diff
bash $S 0ab58c120939093fea90822f376e1866fc714d1f $B/15278/cand_P11 $P/P11.cand.diff $P/W04.abs.diff
bash $S 0ab58c120939093fea90822f376e1866fc714d1f $B/15278/cand_W04 $P/W04.cand.diff $P/W04.abs.diff
bash $S 973fa566521037ac140dcece73fceae50ee522f1 $B/15280/base $P/W41.abs.diff
bash $S 973fa566521037ac140dcece73fceae50ee522f1 $B/15280/gold $P/W41.gold.diff $P/W41.abs.diff
bash $S 973fa566521037ac140dcece73fceae50ee522f1 $B/15280/cand_P24 $P/P24.cand.diff $P/W41.abs.diff
bash $S 973fa566521037ac140dcece73fceae50ee522f1 $B/15280/cand_W41 $P/W41.cand.diff $P/W41.abs.diff
bash $S 652c68ffeebd510a6f59e1b56b3e007d07683ad8 $B/15315/base $P/W10.abs.diff
bash $S 652c68ffeebd510a6f59e1b56b3e007d07683ad8 $B/15315/gold $P/W10.gold.diff $P/W10.abs.diff
bash $S 652c68ffeebd510a6f59e1b56b3e007d07683ad8 $B/15315/cand_P16 $P/P16.cand.diff $P/W10.abs.diff
bash $S 652c68ffeebd510a6f59e1b56b3e007d07683ad8 $B/15315/cand_W10 $P/W10.cand.diff $P/W10.abs.diff
