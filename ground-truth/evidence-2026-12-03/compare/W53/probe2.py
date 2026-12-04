import sys
import types
from unittest import mock

from django.utils import autoreload

m = types.ModuleType('__main__')
m.__spec__ = None
m.__file__ = __file__
with mock.patch.dict(sys.modules, {'__main__': m}), mock.patch('sys.argv', [__file__, 'runserver']):
    before = 'django.__main__' in sys.modules
    autoreload.get_child_arguments()
    print('python manage.py runserver: django.__main__ imported before=%s after=%s' % (before, 'django.__main__' in sys.modules))
