import io

import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=['django.contrib.contenttypes', 'django.contrib.auth'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()

from django.core.management import call_command
from django.core.management.base import OutputWrapper


class WriteOnly:
    def __init__(self):
        self.buf = ''

    def write(self, s):
        self.buf += s


class CountingIO(io.StringIO):
    flushes = 0

    def flush(self):
        CountingIO.flushes += 1
        super().flush()


def run(label, fn):
    try:
        print('%-55s %s' % (label, fn()))
    except Exception as e:
        print('%-55s ERROR %s: %s' % (label, type(e).__name__, e))


def migrate_counting():
    CountingIO.flushes = 0
    out = CountingIO()
    call_command('migrate', stdout=out, verbosity=1)
    return 'flush calls forwarded: %d' % CountingIO.flushes


def unmigrate_write_only():
    out = WriteOnly()
    call_command('migrate', 'auth', 'zero', stdout=out, verbosity=1)
    return 'ok, last line: %r' % out.buf.strip().splitlines()[-1]


run('OutputWrapper(write-only).flush()', lambda: OutputWrapper(WriteOnly()).flush())
run('migrate to a StringIO: flush forwarded', migrate_counting)
run('migrate auth zero with a write-only stdout (reviewers)', unmigrate_write_only)
