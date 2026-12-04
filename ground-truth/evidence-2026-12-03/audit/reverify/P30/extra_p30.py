import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import django  # noqa: E402
from django.conf import settings  # noqa: E402

settings.configure(INSTALLED_APPS=[])
django.setup()

from django.db import models  # noqa: E402
from django.db.migrations.writer import MigrationWriter  # noqa: E402

import extra_enummod as m  # noqa: E402

cases = [
    ("Odd[it's]", m.Odd["it's"]),
    ('Odd[new\\nline]', m.Odd['new\nline']),
    ('Odd[sp ace]', m.Odd['sp ace']),
    ('Perm.R|Perm.W (alias RW)', m.Perm.R | m.Perm.W),
    ('Perm.R|Perm.X (no alias)', m.Perm.R | m.Perm.X),
    ('CharField(choices with Odd default)', models.IntegerField(default=m.Odd['sp ace'])),
]
for label, value in cases:
    try:
        s, imports = MigrationWriter.serialize(value)
    except (ValueError, TypeError) as e:
        print('%-36s SERIALIZE ERROR %r' % (label, e))
        continue
    ns = {}
    try:
        for imp in sorted(imports):
            exec(imp, ns)
        exec('from django.db import models', ns)
        back = eval(s, ns)
        ok = back.deconstruct()[1:] == value.deconstruct()[1:] if isinstance(value, models.Field) else back == value
        rt = 'roundtrip-ok' if ok else 'MISMATCH'
    except (KeyError, SyntaxError, AttributeError, NameError, ValueError) as e:
        rt = 'LOAD ERROR %s: %s' % (type(e).__name__, e)
    print('%-36s %s | %s' % (label, s, rt))
