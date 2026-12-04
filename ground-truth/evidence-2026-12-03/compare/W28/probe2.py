import timeit

import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db.models.sql.query import Query

q = Query(None)
for v in ([1, 2], (1, 2), [5], ['ab'], [[1, 2]]):
    try:
        r = q.resolve_lookup_value(v, None, True)
        print('resolve_lookup_value(%r) -> %r (%s)' % (v, r, type(r).__name__))
    except TypeError as exc:
        print('resolve_lookup_value(%r) -> TypeError %s' % (v, exc))
for n in (2, 20):
    v = list(range(n))
    print('resolve_lookup_value(list of %d) x100000: %.3fs' % (n, timeit.timeit(lambda: q.resolve_lookup_value(v, None, True), number=100000)))
