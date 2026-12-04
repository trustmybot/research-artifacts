import collections
import time
import tracemalloc

import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection, models
from django.db.models import F


class Item(models.Model):
    name = models.CharField(max_length=10)
    n = models.IntegerField(default=0)

    class Meta:
        app_label = 'probe'


with connection.schema_editor() as e:
    e.create_model(Item)
for i, s in enumerate(['ab', 'a', 'b']):
    Item.objects.create(name=s, n=i)

Range = collections.namedtuple('Range', ['near', 'far'])


def run(label, fn):
    try:
        print(label, '->', fn())
    except (TypeError, ValueError) as exc:
        print(label, '-> %s: %s' % (type(exc).__name__, exc))


run("name__in=['ab']", lambda: sorted(Item.objects.filter(name__in=['ab']).values_list('name', flat=True)))
run("name__in=('ab',)", lambda: sorted(Item.objects.filter(name__in=('ab',)).values_list('name', flat=True)))
run("n__range=Range(0, 1)", lambda: sorted(Item.objects.filter(n__range=Range(0, 1)).values_list('n', flat=True)))
run("n__range=Range(F('n'), 1)", lambda: sorted(Item.objects.filter(n__range=Range(F('n'), 1)).values_list('n', flat=True)))
q = Item.objects.filter(n__in=[1, 2]).query
run("type of rhs for n__in=[1, 2]", lambda: type(q.where.children[0].rhs).__name__)

for size in (10000, 100000):
    vals = list(range(size))
    tracemalloc.start()
    t0 = time.perf_counter()
    for _ in range(5):
        Item.objects.filter(n__in=vals).query
    dt = time.perf_counter() - t0
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    print('build filter(n__in=list of %d) x5: %.3fs, tracemalloc peak %d KiB' % (size, dt, peak // 1024))
