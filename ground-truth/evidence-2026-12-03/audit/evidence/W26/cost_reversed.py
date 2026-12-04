"""Cost of reversed(OrderedSet) for django__django-14089. Run with PYTHONPATH=<django tree>.

For several sizes, measures time per call and peak extra memory of:
  last  = next(reversed(s))                    (take the last item)
  tail  = list(itertools.islice(reversed(s), 3)) (take the last three items)
  full  = list(reversed(s))                    (consume everything)
"""
import itertools
import time
import tracemalloc

from django.utils.datastructures import OrderedSet

OPS = {
    'last': lambda s: next(reversed(s)),
    'tail': lambda s: list(itertools.islice(reversed(s), 3)),
    'full': lambda s: len(list(reversed(s))),
}

for n in (1_000, 100_000, 2_000_000):
    s = OrderedSet(range(n))
    for name, op in OPS.items():
        reps = 5 if name == 'full' and n > 100_000 else 50
        tracemalloc.start()
        t = time.perf_counter()
        for _ in range(reps):
            result = op(s)
        per = (time.perf_counter() - t) / reps
        peak = tracemalloc.get_traced_memory()[1]
        tracemalloc.stop()
        print('n=%-9d %-4s result=%-12r per call=%.6f s  peak extra memory=%.2f MB' % (n, name, result, per, peak / 1e6))
