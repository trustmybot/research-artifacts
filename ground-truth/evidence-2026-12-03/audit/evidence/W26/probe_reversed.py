"""reversed(OrderedSet) probe for django__django-14089. Run with PYTHONPATH=<django tree>.

Prints behaviour per case, then the cost of taking the last item with next(reversed(s)) on a large set.
"""
import collections.abc
import time
import tracemalloc

from django.utils.datastructures import OrderedSet


def show(name, fn):
    print('##', name)
    try:
        print('result:', fn())
    except Exception as e:
        print('error:', type(e).__name__, e)


def add_during():
    s = OrderedSet([1, 2, 3])
    it = reversed(s)
    out = [next(it)]
    s.add(4)
    out.extend(it)
    return out


def discard_during():
    s = OrderedSet([1, 2, 3])
    it = reversed(s)
    out = [next(it)]
    s.discard(1)
    out.extend(it)
    return out


def forward_add_during():
    s = OrderedSet([1, 2, 3])
    it = iter(s)
    out = [next(it)]
    s.add(4)
    out.extend(it)
    return out


def remove_while_reversing():
    s = OrderedSet(range(5))
    for x in reversed(s):
        if x % 2:
            s.remove(x)
    return list(s)


show('basic', lambda: list(reversed(OrderedSet('abcab'))))
show('empty', lambda: list(reversed(OrderedSet())))
show('iterator type', lambda: (type(reversed(OrderedSet([1]))).__name__, isinstance(reversed(OrderedSet([1])), collections.abc.Iterator)))
show('reversed of reversed iterator', lambda: list(reversed(reversed(OrderedSet([1, 2, 3])))) if hasattr(reversed(OrderedSet([1])), '__reversed__') else 'iterator not reversible')
show('length_hint', lambda: reversed(OrderedSet([1, 2, 3])).__length_hint__())
show('isinstance Reversible', lambda: isinstance(OrderedSet(), collections.abc.Reversible))
show('add during reversed iteration', add_during)
show('discard during reversed iteration', discard_during)
show('forward iter: add during iteration (for comparison)', forward_add_during)
show('remove odd items while iterating reversed(s)', remove_while_reversing)

N = 2_000_000
s = OrderedSet(range(N))
print('## cost of next(reversed(s)) on %d items' % N)
tracemalloc.start()
t = time.perf_counter()
for _ in range(20):
    last = next(reversed(s))
elapsed = (time.perf_counter() - t) / 20
peak = tracemalloc.get_traced_memory()[1]
tracemalloc.stop()
print('last item:', last)
print('per call: %.6f s' % elapsed)
print('peak extra memory: %.1f MB' % (peak / 1e6))
