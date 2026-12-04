import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
)
django.setup()

import sqlalchemy
from django.contrib.auth.models import Group
from django.core.management import call_command
from sqlalchemy.util import KeyedTuple

call_command("migrate", verbosity=0, run_syncdb=True)
for i in range(1, 8):
    Group.objects.create(id=i, name="g%d" % i)

row = KeyedTuple([2, 5], labels=["lo", "hi"])
print("sqlalchemy", sqlalchemy.__version__, "| KeyedTuple mro:", [c.__name__ for c in type(row).__mro__])
print("is tuple:", isinstance(row, tuple), "| has _fields:", hasattr(row, "_fields"), "| type has _make:", hasattr(type(row), "_make"))
for label, lookup in (("id__range", {"id__range": row}), ("id__in", {"id__in": row})):
    try:
        print(label, "->", sorted(Group.objects.filter(**lookup).values_list("id", flat=True)))
    except (TypeError, ValueError, AttributeError) as exc:
        print(label, "-> RAISED", type(exc).__name__, exc)
