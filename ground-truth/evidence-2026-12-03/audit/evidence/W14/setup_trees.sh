#!/bin/bash
set -u
B=${B:-$TMPDIR/audit/b3}
P=$B/patches
mk() {
  inst=$1; sha=$2; name=$3; patchfile=$4; testsheet=$5
  d=$B/trees/$inst/$name
  if [ -d "$d" ]; then echo "exists $d"; return; fi
  mkdir -p $B/trees/$inst
  tmp=$(mktemp -d $B/trees/$inst/x.XXXX)
  tar -xzf $B/dl/django-$sha.tar.gz -C $tmp
  mv $tmp/django-$sha $d && rmdir $tmp
  if [ "$patchfile" != "-" ]; then
    (cd $d && patch -p1 --no-backup-if-mismatch < $P/$patchfile) || echo "PATCH FAIL $name $patchfile"
  fi
  (cd $d && patch -p1 --no-backup-if-mismatch < $P/$testsheet.abs_test_patch.diff) || echo "TESTPATCH FAIL $name"
}
mk 11815 e02f67ef2d03d48128e7a118bf75f0418e24e8ac base - P30
mk 11815 e02f67ef2d03d48128e7a118bf75f0418e24e8ac gold P30.gold_patch.diff P30
mk 11815 e02f67ef2d03d48128e7a118bf75f0418e24e8ac P30 P30.candidate_patch.diff P30
mk 11815 e02f67ef2d03d48128e7a118bf75f0418e24e8ac W18 W18.candidate_patch.diff W18
mk 11848 f0adf3b9b7a19cdee05368ff0c0c2d087f011180 base - W57
mk 11848 f0adf3b9b7a19cdee05368ff0c0c2d087f011180 gold W57.gold_patch.diff W57
mk 11848 f0adf3b9b7a19cdee05368ff0c0c2d087f011180 W57 W57.candidate_patch.diff W57
mk 11885 04ac9b45a34440fa447feb6ae934687aacbfc5f4 base - W14
mk 11885 04ac9b45a34440fa447feb6ae934687aacbfc5f4 gold W14.gold_patch.diff W14
mk 11885 04ac9b45a34440fa447feb6ae934687aacbfc5f4 W14 W14.candidate_patch.diff W14
mk 11999 84633905273fc916e3d17883810d9969c03f73c2 base - P06
mk 11999 84633905273fc916e3d17883810d9969c03f73c2 gold P06.gold_patch.diff P06
mk 11999 84633905273fc916e3d17883810d9969c03f73c2 P06 P06.candidate_patch.diff P06
mk 11999 84633905273fc916e3d17883810d9969c03f73c2 W15 W15.candidate_patch.diff W15
