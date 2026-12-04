import django
from django.conf import settings

settings.configure(
    DATABASES={
        "default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"},
        "other": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"},
    },
    INSTALLED_APPS=["w43app"],
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
    USE_TZ=False,
)
django.setup()

from django.core import serializers
from django.db import connections
from w43app.models import Master, Parent, PlainTag, TagActive

for alias in ("default", "other"):
    with connections[alias].schema_editor() as editor:
        for model in (Master, TagActive, PlainTag, Parent):
            editor.create_model(model)


def show(label, build):
    try:
        print("RESULT %s: %s" % (label, build()))
    except Exception as error:
        print("RESULT %s: %s" % (label, type(error).__name__))


master = Master.objects.create(name="m")
parent = Parent.objects.create(name="p")
shown = TagActive.objects.create(name="on", master=master, active=True)
hidden = TagActive.objects.create(name="off", master=master, active=False)
parent.act.add(shown, hidden)
show("related manager sees pks", lambda: [tag.pk for tag in parent.act.all()])
show("serialized pks, default manager hides one tag", lambda: serializers.serialize("python", [parent])[0]["fields"]["act"])

for index in range(5):
    PlainTag.objects.using("other").create(name="pad%d" % index, master=Master.objects.using("other").create(name="x"))
Parent.objects.using("other").create(name="pad1")
Parent.objects.using("other").create(name="pad2")
remote = Parent.objects.using("other").create(name="remote")
remote.plain.add(PlainTag.objects.using("other").create(name="t", master=Master.objects.using("other").create(name="y")))
remote = Parent.objects.using("other").get(pk=remote.pk)
show("other database, related manager sees pks", lambda: [tag.pk for tag in remote.plain.all()])
show("other database, serialized pks", lambda: serializers.serialize("python", [remote])[0]["fields"]["plain"])
