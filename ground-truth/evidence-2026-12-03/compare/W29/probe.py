import io
from unittest import mock

import django
from django.conf import settings
settings.configure(DEBUG=True, SECRET_KEY='k', INSTALLED_APPS=['django.contrib.contenttypes'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.core.management import CommandError
from django.core.management.commands import runserver


def run_cmd(*args):
    out = io.StringIO()
    cmd = runserver.Command(stdout=out, stderr=out)
    with mock.patch.object(runserver, 'run'):
        try:
            cmd.run_from_argv(['manage.py', 'runserver', '--noreload'] + list(args))
        except (CommandError, SystemExit) as exc:
            return 'error %s: %s' % (type(exc).__name__, exc)
    text = out.getvalue()
    return 'system-checks-msg=%s unapplied-migrations-msg=%s' % ('Performing system checks' in text, 'unapplied migration' in text)


print('manage.py runserver --noreload:', run_cmd())
print('manage.py runserver --noreload --skip-checks:', run_cmd('--skip-checks'))

out = io.StringIO()
cmd = runserver.Command(stdout=out)
cmd.addr, cmd.port, cmd.use_ipv6, cmd._raw_ipv6, cmd.protocol = '127.0.0.1', '8000', False, False, 'http'
with mock.patch.object(runserver, 'run'):
    try:
        cmd.inner_run(use_threading=True, use_reloader=False)
        print('Command.inner_run() with options lacking skip_checks: ok, checks message=%s' % ('Performing system checks' in out.getvalue()))
    except KeyError as exc:
        print('Command.inner_run() with options lacking skip_checks: KeyError', exc)
