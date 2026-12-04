import sys
import time
import tracemalloc
sys.path.insert(0, sys.argv[1])
from django.utils.datastructures import OrderedSet


def attempt(fn):
    try:
        return fn()
    except (TypeError, RuntimeError) as e:
        return f'{type(e).__name__}: {e}'


print('order:', attempt(lambda: list(reversed(OrderedSet('abcab')))))
print('empty:', attempt(lambda: list(reversed(OrderedSet()))))


def mutate():
    s = OrderedSet([1, 2, 3])
    it = reversed(s)
    next(it)
    s.discard(1)
    return list(it)


print('mutate during reversed:', attempt(mutate))


def add_during():
    s = OrderedSet([1, 2, 3])
    out = []
    for x in reversed(s):
        out.append(x)
        if x == 3:
            s.add(4)
    return out


print('add during reversed:', attempt(add_during))

for n in (100_000, 2_000_000):
    s = OrderedSet(range(n))
    try:
        reversed(s)
    except TypeError as e:
        print(f'n={n}: TypeError {e}')
        continue
    tracemalloc.start()
    t = time.perf_counter()
    for _ in range(20):
        first = next(reversed(s))
    dt = (time.perf_counter() - t) / 20
    peak = tracemalloc.get_traced_memory()[1]
    tracemalloc.stop()
    print(f'n={n}: next(reversed(s))={first} time/call={dt * 1e3:.4f} ms peak_alloc={peak / 1e6:.2f} MB')
