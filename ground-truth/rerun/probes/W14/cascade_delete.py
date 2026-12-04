import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["w14app"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django.db import connection, transaction

from w14app.models import A, B, Entry, Owner

with connection.schema_editor() as editor:
    for model in (Owner, A, B, Entry):
        editor.create_model(model)

owner = Owner.objects.create(pk=1)
a = A.objects.create(pk=1, owner=owner)
b = B.objects.create(pk=1, owner=owner)
Entry.objects.create(pk=1, a=a)
Entry.objects.create(pk=2, b=b)
Entry.objects.create(pk=3, a=a, b=b)

try:
    with transaction.atomic():
        total, per_model = owner.delete()
    print("RESULT owner.delete() -> deleted %d %r" % (total, sorted(per_model.items())))
except Exception as error:
    print("RESULT owner.delete() -> %s" % type(error).__name__)
print("RESULT rows left: owner=%d a=%d b=%d entry=%d" % (
    Owner.objects.count(), A.objects.count(), B.objects.count(), Entry.objects.count()))
