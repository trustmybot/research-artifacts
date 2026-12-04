import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django.contrib.auth.models import Group
from django.db import connection

with connection.schema_editor() as editor:
    editor.create_model(Group)

for number in range(1, 8):
    Group.objects.create(id=number, name="g%d" % number)


class KeyedRow(tuple):
    """Stands in for SQLAlchemy 1.3's KeyedTuple: built from one iterable, _fields on the instance, no _make."""

    def __new__(cls, values, labels=None):
        row = tuple.__new__(cls, values)
        row.__dict__["_fields"] = tuple(labels or ())
        return row


row = KeyedRow([2, 5], labels=["lo", "hi"])
print("RESULT shape: is_tuple=%r instance_has__fields=%r type_has__make=%r" % (
    isinstance(row, tuple), hasattr(row, "_fields"), hasattr(type(row), "_make")))
for lookup in ("id__range", "id__in"):
    try:
        print("RESULT Group.objects.filter(%s=row): %r" % (lookup, sorted(Group.objects.filter(**{lookup: row}).values_list("id", flat=True))))
    except Exception as error:
        print("RESULT Group.objects.filter(%s=row): %s: %s" % (lookup, type(error).__name__, error))
