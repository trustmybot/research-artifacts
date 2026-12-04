import os
import subprocess
import sys
import tempfile
from types import SimpleNamespace
from unittest import mock

from django.utils import autoreload

child = os.path.join(tempfile.mkdtemp(), 'child.py')
with open(child, 'w') as f:
    f.write('import sys\nprint("child _xoptions=%r utf8_mode=%r argv=%r" % (sys._xoptions, sys.flags.utf8_mode, sys.argv[1:]))\n')

print('parent implementation=%s _xoptions=%r warnoptions=%r' % (sys.implementation.name, sys._xoptions, sys.warnoptions))


def show(label, fn):
    try:
        out = fn()
        print('%s -> %r' % (label, [a for a in out if a != sys.executable]))
    except Exception as e:
        print('%s -> ERROR %s: %s' % (label, type(e).__name__, e))


with mock.patch.object(sys, 'argv', [child, 'runserver']):
    show('real cpython, script', autoreload.get_child_arguments)
    args = autoreload.get_child_arguments()
    r = subprocess.run(args, capture_output=True, text=True)
    print('real child run:', r.stdout.strip(), r.stderr.strip()[-300:])

    with mock.patch.object(sys, 'implementation', SimpleNamespace(name='pypy')):
        show('mocked pypy with _xoptions', autoreload.get_child_arguments)

    saved = sys._xoptions
    del sys._xoptions
    try:
        with mock.patch.object(sys, 'implementation', SimpleNamespace(name='ironpython')):
            show('mocked implementation without sys._xoptions', autoreload.get_child_arguments)
    finally:
        sys._xoptions = saved

    with mock.patch.object(sys, '_xoptions', {}):
        show('cpython, empty _xoptions', autoreload.get_child_arguments)
    with mock.patch.object(sys, '_xoptions', {'a': 'b=c', 'e': ''}):
        show('cpython, values with = and empty string', autoreload.get_child_arguments)

with mock.patch.dict(sys.modules, {'__main__': __import__('django.__main__').__main__}):
    with mock.patch.object(sys, 'argv', [sys.modules['django.__main__'].__file__, 'runserver']):
        show('real cpython, python -m django', autoreload.get_child_arguments)
