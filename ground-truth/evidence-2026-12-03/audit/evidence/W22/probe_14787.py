import inspect
from functools import wraps

from django.utils.decorators import method_decorator

seen = {}


def mark(f):
    f.is_marked = True
    return f


def reads_marker(func):
    @wraps(func)
    def inner(*args, **kwargs):
        seen['marker'] = getattr(func, 'is_marked', 'MISSING')
        return func(*args, **kwargs)
    return inner


class MarkedView:
    @method_decorator(reads_marker)
    @mark
    def method(self):
        return 'ok'


def plain_function():
    return 'ok'


mark(plain_function)
reads_marker(plain_function)()
print('reference: same decorator on a plain marked function sees is_marked =', seen['marker'])
seen.clear()
MarkedView().method()
print('method_decorator(reads_marker) over @mark: decorator sees is_marked =', seen['marker'])


def introspect(func):
    @wraps(func)
    def inner(*args, **kwargs):
        seen['signature'] = str(inspect.signature(func))
        seen['unwrap_name'] = getattr(inspect.unwrap(func), '__name__', 'NO __name__')
        seen['__wrapped__'] = getattr(getattr(func, '__wrapped__', None), '__name__', None)
        seen['type'] = type(func).__name__
        return func(*args, **kwargs)
    return inner


class Introspected:
    @method_decorator(introspect)
    def method(self, a, b=2):
        return a + b


seen.clear()
print('result', Introspected().method(1))
for k in ('type', 'signature', 'unwrap_name', '__wrapped__'):
    print('introspect %s = %s' % (k, seen[k]))


def issue_logger(func):
    @wraps(func)
    def inner(*args, **kwargs):
        try:
            result = func(*args, **kwargs)
        except Exception as e:
            result = str(e)
        finally:
            seen['log'] = '%s called with args: %s and kwargs: %s resulting: %s' % (func.__name__, args, kwargs, result)
        return result
    return inner


class IssueTest:
    @method_decorator(issue_logger)
    def hello_world(self):
        return 'hello'


seen.clear()
IssueTest().hello_world()
print('issue example log:', seen['log'])


def outer_dict_reader(func):
    @wraps(func)
    def inner(*args, **kwargs):
        seen['dict_keys'] = sorted(k for k in getattr(func, '__dict__', {}) if not k.startswith('__'))
        return func(*args, **kwargs)
    return inner


class Multi:
    @method_decorator([outer_dict_reader, reads_marker])
    @mark
    def method(self):
        return 'ok'


seen.clear()
Multi().method()
print('multi decorators: outer sees dict keys', seen['dict_keys'], '; inner sees is_marked =', seen['marker'])
