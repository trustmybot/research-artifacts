import sys
import types
from importlib.machinery import ModuleSpec
from unittest import mock

import django
import django.__main__
from django.utils import autoreload

HERE = __file__


def fake_main(spec, file=HERE):
    m = types.ModuleType('__main__')
    m.__spec__ = spec
    m.__file__ = file
    return m


cases = [
    ('python -m django runserver', ModuleSpec('django.__main__', None), django.__main__.__file__),
    ('python -m utility_pkg runserver (pkg/__main__.py)', ModuleSpec('utility_pkg.__main__', None), HERE),
    ('python -m utility_pkg.runner runserver (plain module)', ModuleSpec('utility_pkg.runner', None), HERE),
    ('python <path>/django/__main__.py runserver (script)', None, django.__main__.__file__),
    ('python manage.py runserver', None, HERE),
]
for label, spec, argv0 in cases:
    with mock.patch.dict(sys.modules, {'__main__': fake_main(spec, argv0)}), \
            mock.patch('sys.argv', [argv0, 'runserver']), mock.patch('sys.warnoptions', []):
        try:
            args = autoreload.get_child_arguments()[1:]
            args = ['<argv0>' if a == argv0 else a for a in args]
            print(label, '->', args)
        except RuntimeError as exc:
            print(label, '-> RuntimeError', exc)
