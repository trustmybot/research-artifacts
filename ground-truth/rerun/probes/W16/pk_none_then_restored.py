import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["w16app"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django.db import connection, transaction

from w16app.models import Blog, Tagged

with connection.schema_editor() as editor:
    for model in (Tagged, Blog):
        editor.create_model(model)


def reset_and_restore(label, model):
    obj = model.objects.create(name="a")
    saved = obj.pk
    obj.pk = None
    obj.pk = saved
    obj.name = "b"
    try:
        with transaction.atomic():
            obj.save()
        print("RESULT %s -> saved, rows=%d, name=%s" % (label, model.objects.count(), model.objects.get(pk=saved).name))
    except Exception as error:
        print("RESULT %s -> %s" % (label, type(error).__name__))


reset_and_restore("UUID pk with a default: pk=None, pk=<saved pk>, save()", Tagged)
reset_and_restore("auto pk: pk=None, pk=<saved pk>, save()", Blog)
