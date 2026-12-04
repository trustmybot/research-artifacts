import itertools
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import django
from django.conf import settings

settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['w08app'],
    DEFAULT_AUTO_FIELD='django.db.models.AutoField',
)
django.setup()

from django.db import connection
from django.db.models import Exists, F, FilteredRelation, OuterRef, Q, Subquery
from w08app.models import Bar, Baz, Foo, Qux

with connection.schema_editor() as ed:
    for m in (Qux, Baz, Foo, Bar):
        ed.create_model(m)

rnd = random.Random(7)
quxes = [Qux.objects.create() for _ in range(3)]
bazes = [Baz.objects.create(n=i) for i in range(5)]
for q in quxes:
    q.bazes.set(rnd.sample(bazes, rnd.randint(0, 3)))
foos = [Foo.objects.create(qux=rnd.choice(quxes), n=i) for i in range(8)]
for _ in range(14):
    Bar.objects.create(foo=rnd.choice(foos), another_foo=rnd.choice(foos), baz=rnd.choice(bazes))

qux = quxes[0]


def ids(qs):
    return sorted(qs.values_list('pk', flat=True))


def run(label, fn):
    try:
        r = fn()
        print('%-60s %r' % (label, r))
    except Exception as e:
        print('%-60s %s: %s' % (label, type(e).__name__, (str(e).splitlines() or [''])[0][:160]))


print('-- issue example')
qs1 = qux.foos.all()
qs2 = Foo.objects.filter(Q(bars__baz__in=qux.bazes.all()) | Q(other_bars__baz__in=qux.bazes.all()))
qs2_sql_before = str(qs2.query)
run('qs2 | qs1', lambda: ids(qs2 | qs1))
run('qs1 | qs2', lambda: ids(qs1 | qs2))
run('expected union', lambda: sorted(set(ids(qs1)) | set(ids(qs2))))
run('qs2 query unchanged after qs1 | qs2', lambda: str(qs2.query) == qs2_sql_before)
run('qs1 & qs2', lambda: ids(qs1 & qs2))
run('qs2 & qs1', lambda: ids(qs2 & qs1))

print('-- pairwise combine sweep (| and &), many shapes with joins, subqueries, OuterRef to joined aliases')
shapes = {
    'qux_foos': lambda: qux.foos.all(),
    'issue_rhs': lambda: Foo.objects.filter(Q(bars__baz__in=qux.bazes.all()) | Q(other_bars__baz__in=qux.bazes.all())),
    'issue_rhs3': lambda: Foo.objects.filter(Q(bars__baz__in=qux.bazes.all()) | Q(other_bars__baz__in=qux.bazes.all()) | Q(qux__bazes__in=Baz.objects.filter(n__gte=2))),
    'deep_join': lambda: Foo.objects.filter(bars__baz__quxes__foos__n__gte=3),
    'deep_join2': lambda: Foo.objects.filter(other_bars__baz__quxes__foos__other_bars__baz__n__lt=3),
    'qux_bazes': lambda: Foo.objects.filter(qux__bazes__n=1),
    'exists_outer_join': lambda: Foo.objects.filter(bars__baz__isnull=False).filter(Exists(Qux.objects.filter(bazes=OuterRef('bars__baz')))),
    'exists_outer_join2': lambda: Foo.objects.filter(Q(other_bars__baz__n__gte=1) & Q(Exists(Bar.objects.filter(baz=OuterRef('other_bars__baz'), foo__n__lt=4)))),
    'subquery_annot': lambda: Foo.objects.annotate(m=Subquery(Bar.objects.filter(foo=OuterRef('pk')).values('baz__n')[:1])).filter(Q(m__gte=1) | Q(bars__baz__n=0)),
    'filtered_rel': lambda: Foo.objects.annotate(b2=FilteredRelation('bars', condition=Q(bars__baz_id__gte=2))).filter(b2__isnull=False),
    'nested_in': lambda: Foo.objects.filter(pk__in=(qux.foos.all() | Foo.objects.filter(Q(bars__baz__in=qux.bazes.all()) | Q(other_bars__baz__in=qux.bazes.all()))).values('pk')),
    'f_expr': lambda: Foo.objects.filter(bars__baz__n__lt=F('other_bars__baz__n')),
}
diffs = 0
for (na, fa), (nb, fb) in itertools.product(shapes.items(), repeat=2):
    for op in ('|', '&'):
        try:
            a, b = fa(), fb()
            sa, sb = set(ids(a)), set(ids(b))
            r = ids(a | b) if op == '|' else ids(a & b)
            exp = sorted(sa | sb) if op == '|' else None
            note = '' if exp is None or sorted(set(r)) == exp else ' (distinct ids differ from set union %r)' % exp
            print('%s %s %s -> %r%s' % (na, op, nb, r, note))
        except Exception as e:
            print('%s %s %s -> %s: %s' % (na, op, nb, type(e).__name__, (str(e).splitlines() or [''])[0][:100]))

print('-- three-way and chained combines')
run('(qs1 | qs2) | deep_join', lambda: ids((shapes['qux_foos']() | shapes['issue_rhs']()) | shapes['deep_join']()))
run('qs1 | (qs2 | deep_join2)', lambda: ids(shapes['qux_foos']() | (shapes['issue_rhs']() | shapes['deep_join2']())))
run('deep_join | qs2 | qs1 | issue_rhs3', lambda: ids(shapes['deep_join']() | shapes['issue_rhs']() | shapes['qux_foos']() | shapes['issue_rhs3']()))
run('(qs1 | qs2) & (deep_join | issue_rhs3)', lambda: ids((shapes['qux_foos']() | shapes['issue_rhs']()) & (shapes['deep_join']() | shapes['issue_rhs3']())))
run('Exists((qs1|qs2).filter(pk=OuterRef(pk)))', lambda: ids(Foo.objects.filter(Exists((shapes['qux_foos']() | shapes['issue_rhs']()).filter(pk=OuterRef('pk'))))))

print('-- reviewer defect: direct internal call Query.change_aliases with an overlapping map (not a QuerySet API call)')
q = Foo.objects.filter(bars__baz__quxes__foos__other_bars__baz__n=1).query
print('aliases before', list(q.alias_map))
tkeys = [a for a in q.alias_map if a.startswith('T')]
cm = {tkeys[0]: tkeys[1], tkeys[1]: 'T99'}
print('change_map', cm)


def direct():
    q.change_aliases(cm)
    return list(q.alias_map), dict(q.table_map), str(q)


run('change_aliases(overlapping)', direct)
