import inspect
import sys
sys.path.insert(0, sys.argv[1])
from functools import wraps
from django.utils.decorators import method_decorator

seen = {}


def logger(func):
    @wraps(func)
    def inner(*args, **kwargs):
        seen['name'] = func.__name__
        seen['qualname'] = func.__qualname__
        seen['doc'] = func.__doc__
        seen['annotations'] = func.__annotations__
        seen['has __wrapped__'] = hasattr(func, '__wrapped__')
        seen['custom attr'] = getattr(func, 'login_required', '<missing>')
        seen['signature'] = str(inspect.signature(func))
        return func(*args, **kwargs)
    return inner


def tag(f):
    f.login_required = True
    return f


class Test:
    @method_decorator(logger)
    @tag
    def hello_world(self, x: int = 1) -> str:
        """doc"""
        return 'hello %s' % x


try:
    print('call:', Test().hello_world(2))
except AttributeError as e:
    print('call: AttributeError', e)
for k, v in seen.items():
    print(f'  {k}: {v!r}')
