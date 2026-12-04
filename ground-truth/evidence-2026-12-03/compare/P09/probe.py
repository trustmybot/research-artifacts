import time

import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['p09app'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import DatabaseError, connection
from django.test.utils import CaptureQueriesContext
from p09app.models import Num

with connection.schema_editor() as ed:
    ed.create_model(Num)
for i in range(10):
    Num.objects.create(n=i)

lo = Num.objects.filter(n__lt=2)
hi = Num.objects.filter(n__gt=7)
mid = Num.objects.filter(n=5)


def attempt(label, fn):
    try:
        with CaptureQueriesContext(connection) as c:
            r = fn()
        print(label, '->', r, '| queries', len(c))
    except (DatabaseError, ValueError, TypeError) as e:
        print(label, '-> ERROR', type(e).__name__, str(e)[:80])


attempt('1 issue: lo.union(hi).none()', lambda: sorted(x.n for x in lo.union(hi).none()))
attempt('2 lo.union(hi).none().count()', lambda: lo.union(hi).none().count())
attempt('3 lo.none().union(hi)', lambda: sorted(x.n for x in lo.none().union(hi)))
attempt('4 lo.union(hi).none().union(mid)', lambda: sorted(x.n for x in lo.union(hi).none().union(mid)))
attempt('5 lo.union(hi).none().exists()', lambda: lo.union(hi).none().exists())
attempt('6 lo.union(hi).none().values_list("n")', lambda: list(lo.union(hi).none().values_list('n', flat=True)))
u = lo.union(hi)
u.none()
attempt('7 u = lo.union(hi); u.none(); list(u) (original untouched)', lambda: sorted(x.n for x in u))

for parts in (2, 200):
    qs = Num.objects.filter(n=0).union(*[Num.objects.filter(n=i) for i in range(1, parts)])
    t0 = time.perf_counter()
    for _ in range(200):
        qs._chain()
    print('8 200 clones of a %d-part union: %.4fs' % (parts, time.perf_counter() - t0))
