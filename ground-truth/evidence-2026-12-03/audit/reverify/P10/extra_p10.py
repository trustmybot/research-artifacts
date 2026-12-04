import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import django  # noqa: E402
from django.conf import settings  # noqa: E402

settings.configure(INSTALLED_APPS=[])
django.setup()
from django.db import models  # noqa: E402
from django.db.migrations.writer import MigrationWriter  # noqa: E402

import extra_p10_models as m  # noqa: E402


def try_load(string, imports):
    ns = {}
    try:
        for imp in sorted(imports):
            exec(imp, ns)
        exec('from django.db import models', ns)
        return 'loads -> %r' % (eval(string, ns),)
    except (SyntaxError, NameError, AttributeError, ImportError, KeyError) as e:
        return 'LOAD ERROR %s: %s' % (type(e).__name__, e)


cases = [
    ('local class with no top-level twin', m.make_unique_local()),
    ('TextChoices nested in plain class (member)', m.Container.Choice.A),
    ('IntEnum nested in plain class (class)', m.Container.Size),
    ('IntegerChoices nested in model, field default', models.IntegerField(default=m.Book.Kind.NOVEL)),
    ('Book.kind field deconstructed', m.Book._meta.get_field('kind')),
]
for label, value in cases:
    s, imports = MigrationWriter.serialize(value)
    print('%-48s %s | %s' % (label, s, try_load(s, imports)))
