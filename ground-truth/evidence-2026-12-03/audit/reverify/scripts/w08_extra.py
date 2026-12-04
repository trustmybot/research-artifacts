import itertools
import os
import random
import sys

sys.path.insert(0, '<scratch>/audit/evidence/W08')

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


R = lambda: Q(bars__baz__in=qux.bazes.all()) | Q(other_bars__baz__in=qux.bazes.all())
shapes = {
    'qs1': lambda: qux.foos.all(),
    'issue_rhs': lambda: Foo.objects.filter(R()),
    'excl_mv': lambda: Foo.objects.exclude(bars__baz__n=1),
    'excl_deep': lambda: Foo.objects.exclude(other_bars__baz__quxes__foos__n__lt=3),
    'excl_q_or': lambda: Foo.objects.exclude(Q(bars__baz__n=2) | Q(other_bars__baz__n=3)),
    'filter_then_excl': lambda: Foo.objects.filter(bars__baz__n__gte=1).exclude(bars__baz__n=4),
    'in_rhs_joined': lambda: Foo.objects.filter(qux__in=Qux.objects.filter(bazes__bars__foo__n__gte=2)),
    'in_combined_rhs': lambda: Foo.objects.filter(bars__baz__in=(Baz.objects.filter(quxes__foos__n=1) | Baz.objects.filter(bars__another_foo__n__gt=4))),
    'exists_combined': lambda: Foo.objects.filter(Exists((Bar.objects.filter(foo=OuterRef('pk'), baz__n=1) | Bar.objects.filter(another_foo=OuterRef('pk'), baz__quxes__isnull=False)))),
    'subq_annot_filter': lambda: Foo.objects.annotate(c=Subquery(Bar.objects.filter(another_foo=OuterRef('pk')).values('baz__n')[:1])).filter(Q(c__lt=3) | Q(other_bars__baz__n=4)),
}
for (na, fa), (nb, fb) in itertools.product(shapes.items(), repeat=2):
    for op in ('|', '&'):
        try:
            r = ids(fa() | fb()) if op == '|' else ids(fa() & fb())
            print('%s %s %s -> %r' % (na, op, nb, r))
        except Exception as e:
            print('%s %s %s -> %s: %s' % (na, op, nb, type(e).__name__, (str(e).splitlines() or [''])[0][:100]))
print('-- chained / nested')
run('(qs1|issue)|excl_deep then exclude', lambda: ids(((shapes['qs1']() | shapes['issue_rhs']()) | shapes['excl_deep']()).exclude(bars__baz__n=0)))
run('excl_q_or | (issue | in_combined_rhs)', lambda: ids(shapes['excl_q_or']() | (shapes['issue_rhs']() | shapes['in_combined_rhs']())))
run('pk__in nested combine of excludes', lambda: ids(Foo.objects.filter(pk__in=(shapes['excl_mv']() | shapes['issue_rhs']() | shapes['excl_deep']()).values('pk')) | shapes['issue_rhs']()))
run('Exists over combined excl', lambda: ids(Foo.objects.filter(R()) | Foo.objects.filter(Exists((shapes['excl_deep']() | shapes['issue_rhs']()).filter(pk=OuterRef('pk'))))))
run('values() count over combine', lambda: (shapes['issue_rhs']() | shapes['qs1']() | shapes['excl_q_or']()).distinct().count())
