import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.auth", "django.contrib.contenttypes"],
)
django.setup()

from django import forms
from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.db import DatabaseError, NotSupportedError

call_command("migrate", verbosity=0)
for i in range(10):
    Group.objects.create(id=i, name="g%d" % i)

A = Group.objects.filter(id__lte=1)
B = Group.objects.filter(id__gte=8)
C = Group.objects.filter(id__in=[0, 5])


def U():
    return A.union(B)


def show(label, fn):
    try:
        v = fn()
        if hasattr(v, "__iter__") and not isinstance(v, (str, dict)):
            v = [getattr(x, "id", x) for x in v]
        print("%-52s %r" % (label, v))
    except (DatabaseError, NotSupportedError, TypeError, ValueError, Group.DoesNotExist, ValidationError) as e:
        print("%-52s EXC %s: %s" % (label, type(e).__name__, e))


show("union.none().union(C)", lambda: sorted(x.id for x in U().none().union(C)))
show("C.intersection(union.none())", lambda: sorted(x.id for x in C.intersection(U().none())))
show("union.none().intersection(C)", lambda: sorted(x.id for x in U().none().intersection(C)))
show("C.difference(union.none())", lambda: sorted(x.id for x in C.difference(U().none())))
show("union.none().difference(C)", lambda: sorted(x.id for x in U().none().difference(C)))
show("len(union.none())", lambda: len(U().none()))
show("bool(union.none())", lambda: bool(U().none()))
show("union.none().get(id=0)", lambda: U().none().get(id=0))
show("union.none().values('name')", lambda: list(U().none().values("name")))
show("union.none()[0:5]", lambda: list(U().none()[0:5]))
show("union.none().order_by('name')[:1]", lambda: list(U().none().order_by("name")[:1]))
show("union.none() iterator()", lambda: list(U().none().iterator()))
show("union.none().in_bulk() ", lambda: U().none().in_bulk())
show("ModelChoiceField(union.none()).choices", lambda: list(forms.ModelChoiceField(U().none()).choices))
show("ModelChoiceField(union).clean('0')", lambda: forms.ModelChoiceField(U()).clean("0").id)
show("union.none() used then original union", lambda: (list(U().none()), sorted(x.id for x in A.union(B)))[1])
