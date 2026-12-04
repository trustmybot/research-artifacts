import enum
import re

from django.conf import settings
settings.configure()
import django
django.setup()

from django.db.migrations.writer import MigrationWriter


class Color(enum.Enum):
    RED = 'red'
    GREEN = b'g'


class Perm(enum.IntFlag):
    R = 4
    W = 2


for v in (Color.RED, Color.GREEN, re.S, re.S | re.I, Perm.R | Perm.W, Perm.R):
    s, imports = MigrationWriter.serialize(v)
    try:
        ns = {'re': re, '__main__': __import__('__main__')}
        back = eval(s, ns)
        rt = 'round-trip ok' if back == v else 'round-trip MISMATCH %r' % back
    except Exception as e:
        rt = 'eval fails: %s %s' % (type(e).__name__, e)
    print(repr(v), '->', s, sorted(imports), '|', rt)
