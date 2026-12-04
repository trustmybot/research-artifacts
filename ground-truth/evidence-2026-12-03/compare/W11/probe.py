import django
from django.conf import settings
settings.configure(INSTALLED_APPS=["w11app"], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django.db import connection
from django.forms import inlineformset_factory
from w11app.models import *
with connection.schema_editor() as se:
    for m in (Thing, SubThing, AutoParent, AutoChild):
        se.create_model(m)
FS = inlineformset_factory(Thing, SubThing, fields=["name"], extra=1)
# A: issue, bound
thing = Thing(name="t")
data = {"subthings-TOTAL_FORMS": "1", "subthings-INITIAL_FORMS": "0", "subthings-0-name": "s"}
fs = FS(data, instance=thing)
try:
    ok = fs.is_valid(); thing.save(); fs.save()
    print("A bound issue case: valid=%s subthings=%d thing.id set=%s" % (ok, SubThing.objects.count(), thing.id is not None))
except Exception as e:
    print("A bound issue case ERROR", type(e).__name__, str(e)[:100])
# B: unbound formset for a new Thing
t2 = Thing(name="u")
before = t2.id
fs = FS(instance=t2)
forms = fs.forms
print("B unbound new Thing: id kept=%s ; hidden fk initial=%r" % (t2.id == before, forms[0]["thing"].value() if forms[0]["thing"].value() is None else "uuid"))
# C: AutoField pk preset on unsaved parent
FS2 = inlineformset_factory(AutoParent, AutoChild, fields=["name"], extra=1)
p = AutoParent(pk=77, name="p")
FS2(instance=p).forms
print("C unbound AutoParent(pk=77): pk after building forms =", p.pk)
