"""Public-API probe for django-13809: run the real `manage.py runserver` / `testserver` in a throwaway project.

The project has unapplied migrations (contenttypes, auth) and a registered system check that returns a Warning,
so the output shows whether system checks ran ("Performing system checks", "W999") and whether the
unapplied-migrations notice ran ("unapplied migration").
"""
import os
import subprocess
import sys
import tempfile
import textwrap
import time

proj = tempfile.mkdtemp(prefix='p13809_')
with open(os.path.join(proj, 'probe_settings.py'), 'w') as f:
    f.write(textwrap.dedent('''
        SECRET_KEY = 'x'
        DEBUG = True
        ALLOWED_HOSTS = ['*']
        INSTALLED_APPS = ['django.contrib.contenttypes', 'django.contrib.auth', 'probe_app']
        DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': %r}}
        ROOT_URLCONF = 'probe_urls'
    ''' % os.path.join(proj, 'db.sqlite3')))
with open(os.path.join(proj, 'probe_urls.py'), 'w') as f:
    f.write('urlpatterns = []\n')
os.makedirs(os.path.join(proj, 'probe_app'))
with open(os.path.join(proj, 'probe_app', '__init__.py'), 'w') as f:
    f.write('')
with open(os.path.join(proj, 'probe_app', 'apps.py'), 'w') as f:
    f.write(textwrap.dedent('''
        from django.apps import AppConfig
        from django.core import checks

        def probe_check(app_configs, **kwargs):
            return [checks.Warning('probe system check ran', id='probe.W999')]

        class ProbeAppConfig(AppConfig):
            name = 'probe_app'
            def ready(self):
                checks.register(probe_check)
    '''))

env = dict(os.environ, DJANGO_SETTINGS_MODULE='probe_settings',
           PYTHONPATH=proj + os.pathsep + os.environ['PYTHONPATH'])


def run(label, args, wait=4):
    p = subprocess.Popen([sys.executable, '-u', '-m', 'django'] + args, cwd=proj, env=env,
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
    time.sleep(wait)
    p.terminate()
    out, _ = p.communicate(timeout=10)
    print('--- %s: django-admin %s' % (label, ' '.join(args)))
    print('  system checks ran:          ', 'Performing system checks' in out or 'probe.W999' in out)
    print('  unapplied-migration notice: ', 'unapplied migration' in out)
    print('  server reached startup line:', 'Starting development server' in out)
    lines = [l for l in out.splitlines() if l.strip()]
    for l in lines[:14]:
        print('   |', l)


run('A', ['runserver', '--noreload', '--skip-checks', '127.0.0.1:0'])
run('B', ['runserver', '--noreload', '127.0.0.1:0'])
with open(os.path.join(proj, 'empty.json'), 'w') as f:
    f.write('[]')
run('C', ['testserver', '--noinput', '--addrport', '127.0.0.1:0', os.path.join(proj, 'empty.json')], wait=8)

print('--- D: call_command("runserver", use_reloader=False) with no skip_checks argument, run() stubbed')
from unittest import mock  # noqa: E402
sys.path.insert(0, proj)
os.environ['DJANGO_SETTINGS_MODULE'] = 'probe_settings'
import django  # noqa: E402
django.setup()
from io import StringIO  # noqa: E402
from django.core.management import call_command  # noqa: E402
out = StringIO()
with mock.patch('django.core.management.commands.runserver.run'):
    try:
        call_command('runserver', '127.0.0.1:0', use_reloader=False, stdout=out)
    except BaseException as e:
        print('  raised', type(e).__name__, e)
s = out.getvalue()
print('  system checks ran:          ', 'Performing system checks' in s)
print('  unapplied-migration notice: ', 'unapplied migration' in s)

print('--- E: Command().inner_run() called directly with options lacking skip_checks (not a public entry point)')
from django.core.management.commands.runserver import Command  # noqa: E402
cmd = Command(stdout=StringIO())
cmd.addr, cmd.port, cmd._raw_ipv6, cmd.use_ipv6 = '127.0.0.1', '0', False, False
with mock.patch('django.core.management.commands.runserver.run'):
    try:
        cmd.inner_run(use_threading=True)
        print('  ok, checks ran:', 'Performing system checks' in cmd.stdout._out.getvalue())
    except BaseException as e:
        print('  raised', type(e).__name__, e)
