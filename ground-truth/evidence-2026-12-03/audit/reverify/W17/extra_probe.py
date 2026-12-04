import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[])
django.setup()

from django.db import models
from django.db.migrations.writer import MigrationWriter

from w17x import defs

cases = [
    ("three-level nested classmethod", defs.A.B.C.cm),
    ("enum nested in class, classmethod default", defs.Profile.Kind.default),
    ("local class shadowing module-level Gen", defs.make_generic()),
]
for label, fn in cases:
    src, imports = MigrationWriter.serialize(models.CharField(max_length=5, default=fn))
    ns = {}
    try:
        exec("\n".join(sorted(imports)) + "\nfield = " + src, ns)
        loaded = ns["field"].default
        print("PROBE %s: %s -> loads, default()=%r, same object=%s" % (label, src, loaded(), loaded == fn))
    except Exception as e:
        print("PROBE %s: %s -> %s: %s" % (label, src, type(e).__name__, e))
