set -e
A=<scratch>/audit
B=$TMPDIR/audit/b16
PK=$B/pk
# C04 / C03 patches from md packets
python3 - <<'PY'
import re, os
B=os.environ['TMPDIR']+'/audit/b16/pk'
for name, src in (('P05','<private-packets>/correct/packets/C04.md'),('W17','<private-packets>/correct/packets/C03.md')):
    t=open(src).read()
    os.makedirs(B+'/'+name, exist_ok=True)
    for sec, fn in (('Gold patch','gold_patch.diff'),('SWE-ABS test patch','abs_test_patch.diff'),('Candidate patch','candidate_patch.diff')):
        m=re.search(r'## '+re.escape(sec)+r'\n\n```diff\n(.*?)\n```\n', t, re.S)
        open(B+'/'+name+'/'+fn,'w').write(m.group(1)+'\n')
PY
mk() { # sheet commit
  s=$1; c=$2
  for t in gold candidate; do
    d=$B/$s/$t
    if [ ! -d $d ]; then
      mkdir -p $B/$s; tar xzf $A/cache/django/django-$c.tar.gz -C $B/$s; mv $B/$s/django-$c $d
      (cd $d && patch -p1 --no-backup-if-mismatch < $PK/$s/${t}_patch.diff && patch -p1 --no-backup-if-mismatch < $PK/$s/abs_test_patch.diff)
    fi
  done
  d=$B/$s/base
  if [ ! -d $d ]; then tar xzf $A/cache/django/django-$c.tar.gz -C $B/$s; mv $B/$s/django-$c $d; (cd $d && patch -p1 --no-backup-if-mismatch < $PK/$s/abs_test_patch.diff); fi
}
mk P05 1136aa5005f0ae70fea12796b7e37d6f027b9263
mk W43 1136aa5005f0ae70fea12796b7e37d6f027b9263
mk W11 f64fd47a7627ed6ffe2df2a32ded6ee528a784eb
mk W17 4a72da71001f154ea60906a2f74898d32b7322a7
mk W24 f8fab6f90233c7114d642dfe01a4e6d4cb14ee7d
