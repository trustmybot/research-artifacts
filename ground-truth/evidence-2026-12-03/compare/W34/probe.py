import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['django.contrib.contenttypes'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.core.management import call_command


class WriteOnly:
    def __init__(self):
        self.parts = []

    def write(self, s):
        self.parts.append(s)


class Flushable(WriteOnly):
    flushes = 0

    def flush(self):
        self.flushes += 1


f = Flushable()
call_command('migrate', stdout=f, verbosity=1)
print('migrate with flushable stdout: underlying flush() calls =', f.flushes)

out = WriteOnly()
try:
    call_command('migrate', 'contenttypes', 'zero', stdout=out, verbosity=1)
    print('migrate zero with write-only stdout: ok, %d writes' % len(out.parts))
except AttributeError as exc:
    print('migrate zero with write-only stdout: AttributeError:', exc)
