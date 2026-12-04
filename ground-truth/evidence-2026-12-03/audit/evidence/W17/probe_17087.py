import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], USE_TZ=False)
django.setup()
from django.db import models
from django.db.migrations.writer import MigrationWriter

import w17mod.models as M

cases = {
    "nested module-level Outer.Inner.cm": M.Outer.Inner.cm,
    "local nested LocalOuter.Inner.cm": M.make_local(),
    "local flat Flat.cm (module also has a Flat)": M.make_local_flat(),
}
for label, value in cases.items():
    try:
        s, imports = MigrationWriter.serialize(models.CharField(max_length=10, default=value))
    except Exception as e:
        print(label, "-> serialize raised", type(e).__name__, e)
        continue
    print(label, "->", s)
    src = "\n".join(sorted(imports)) + "\nfrom django.db import models\nfield = " + s + "\nresult = field.default()\n"
    ns = {}
    try:
        exec(compile(src, "<migration>", "exec"), ns)
        print("   migration loads; default() ->", repr(ns["result"]), "| same object as original:", ns["field"].default == value)
    except Exception as e:
        print("   migration fails to load:", type(e).__name__, e)
