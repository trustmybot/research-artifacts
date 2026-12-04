"""Public-API probe for django-13837: real interpreter launches (no fake __main__), printing
django.utils.autoreload.get_child_arguments() from inside a management command, then re-running
the returned argv to check it actually starts the same program again.
"""
import json
import os
import subprocess
import sys
import tempfile
import textwrap
import zipfile

proj = tempfile.mkdtemp(prefix='p13837_')


def w(rel, text):
    path = os.path.join(proj, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        f.write(textwrap.dedent(text))


w('probe_settings.py', '''
    SECRET_KEY = 'x'
    INSTALLED_APPS = ['probe_app']
    DATABASES = {}
''')
w('probe_app/__init__.py', '')
w('probe_app/management/__init__.py', '')
w('probe_app/management/commands/__init__.py', '')
w('probe_app/management/commands/childargs.py', '''
    import json, os
    from django.core.management.base import BaseCommand
    from django.utils import autoreload

    class Command(BaseCommand):
        def handle(self, *a, **o):
            if os.environ.get('PROBE_CHILD'):
                print('CHILD-STARTED-OK')
                return
            try:
                print('ARGS=' + json.dumps(autoreload.get_child_arguments()))
            except Exception as e:
                print('ARGS-ERROR=%s: %s' % (type(e).__name__, e))
''')
w('mypkg/__init__.py', '')
w('mypkg/__main__.py', '''
    from django.core.management import execute_from_command_line
    import sys
    execute_from_command_line(sys.argv)
''')
w('mypkg/cli.py', '''
    from django.core.management import execute_from_command_line
    import sys
    if __name__ == '__main__':
        execute_from_command_line(sys.argv)
''')
w('clipkg/__init__.py', '')
w('clipkg/cli.py', '''
    from django.core.management import execute_from_command_line
    import sys
    if __name__ == '__main__':
        execute_from_command_line(sys.argv)
''')
w('manage.py', '''
    import sys
    from django.core.management import execute_from_command_line
    execute_from_command_line(sys.argv)
''')
w('dirapp/__main__.py', '''
    import sys
    from django.core.management import execute_from_command_line
    execute_from_command_line(sys.argv)
''')
zpath = os.path.join(proj, 'zapp.zip')
with zipfile.ZipFile(zpath, 'w') as z:
    z.write(os.path.join(proj, 'dirapp', '__main__.py'), '__main__.py')

env = dict(os.environ, DJANGO_SETTINGS_MODULE='probe_settings',
           PYTHONPATH=proj + os.pathsep + os.environ['PYTHONPATH'])
env.pop('PROBE_CHILD', None)
import django  # noqa: E402
django_main_file = os.path.join(os.path.dirname(django.__file__), '__main__.py')

cases = [
    ('python -m django', ['-m', 'django', 'childargs']),
    ('python -m mypkg (package with __main__)', ['-m', 'mypkg', 'childargs']),
    ('python -m mypkg.cli (plain module)', ['-m', 'mypkg.cli', 'childargs']),
    ('python -m clipkg.cli (plain module, package has no __main__)', ['-m', 'clipkg.cli', 'childargs']),
    ('python manage.py', ['manage.py', 'childargs']),
    ('python dirapp/ (directory)', ['dirapp', 'childargs']),
    ('python zapp.zip (zipfile)', ['zapp.zip', 'childargs']),
    ('python -Wall -m mypkg', ['-Wall', '-m', 'mypkg', 'childargs']),
]
for label, argv in cases:
    r = subprocess.run([sys.executable] + argv, cwd=proj, env=env, stdout=subprocess.PIPE,
                       stderr=subprocess.STDOUT, universal_newlines=True)
    line = next((l for l in r.stdout.splitlines() if l.startswith('ARGS')), r.stdout.strip()[-300:])
    print('---', label)
    print('   ', line.replace(sys.executable, '<py>').replace(proj, '<proj>'))
    if line.startswith('ARGS='):
        child = json.loads(line[5:])
        r2 = subprocess.run(child, cwd=proj, env=dict(env, PROBE_CHILD='1'), stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, universal_newlines=True)
        ok = 'CHILD-STARTED-OK' in r2.stdout
        print('    re-run of returned argv starts the command again:', ok)
        if not ok:
            print('    ', r2.stdout.strip().splitlines()[-1:] if r2.stdout.strip() else '(no output)')

print('--- SWE-ABS failing-test inputs, with a real importlib ModuleSpec in place of SimpleNamespace(parent=...)')
import types  # noqa: E402
from importlib.machinery import ModuleSpec  # noqa: E402
from unittest import mock  # noqa: E402
from django.utils import autoreload  # noqa: E402
for spec in (types.SimpleNamespace(parent='django'), ModuleSpec('django.__main__', None)):
    fake_main = types.ModuleType('__main__')
    fake_main.__spec__ = spec
    fake_main.__file__ = '/path/to/django/__main__.py'
    with mock.patch.dict(sys.modules, {'__main__': fake_main}), \
            mock.patch('sys.argv', [fake_main.__file__, 'runserver']), mock.patch('sys.warnoptions', []):
        try:
            res = autoreload.get_child_arguments()
            print('   ', type(spec).__name__, '->', [a.replace(sys.executable, '<py>') for a in res])
        except Exception as e:
            print('   ', type(spec).__name__, '-> raised', type(e).__name__, e)
