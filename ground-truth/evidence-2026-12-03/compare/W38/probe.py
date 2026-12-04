import sys
import types
from django.utils import autoreload


def show(label):
    args = autoreload.get_child_arguments()
    print(f'{label}: {[a for a in args[1:]]}')


show(f'real {sys.implementation.name}, _xoptions={sys._xoptions}')

real_impl = sys.implementation
sys.implementation = types.SimpleNamespace(name='pypy', cache_tag=real_impl.cache_tag, version=real_impl.version, hexversion=real_impl.hexversion)
show('simulated sys.implementation.name=pypy, same _xoptions')
sys.implementation = real_impl
