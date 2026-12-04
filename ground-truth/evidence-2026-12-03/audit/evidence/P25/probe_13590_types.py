import os
import time
import typing
import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
)
django.setup()

from django.contrib.auth.models import Group
from django.core.management import call_command
from django.db.models import F

call_command("migrate", verbosity=0, run_syncdb=True)
for i in range(1, 8):
    Group.objects.create(id=i, name="g%d" % i)


def show(label, fn):
    try:
        r = fn()
    except Exception as e:
        r = "EXC %s: %s" % (type(e).__name__, e)
    print("%-55s %r" % (label, r))


ids = lambda qs: sorted(qs.values_list("id", flat=True))


class TypedRange(typing.NamedTuple):
    lo: int
    hi: int


class MyList(list):
    pass


class MyTuple(tuple):
    pass


class TupleWithFields(tuple):
    _fields = ("lo", "hi")


class TupleWithMake(tuple):
    @classmethod
    def _make(cls, it):
        return cls(it)


show("typing.NamedTuple range (2, 4)", lambda: ids(Group.objects.filter(id__range=TypedRange(2, 4))))
show("typing.NamedTuple range (F('id'), 4)", lambda: ids(Group.objects.filter(id__range=TypedRange(F("id"), 4))))
show("MyList in [2, 3]", lambda: ids(Group.objects.filter(id__in=MyList([2, 3]))))
show("MyTuple range (2, 5)", lambda: ids(Group.objects.filter(id__range=MyTuple((2, 5)))))
show("tuple subclass with _fields only, range (2, 5)", lambda: ids(Group.objects.filter(id__range=TupleWithFields((2, 5)))))
show("tuple subclass with _make only, range (2, 5)", lambda: ids(Group.objects.filter(id__range=TupleWithMake((2, 5)))))
st = os.stat_result((1, 2, 3, 4, 5, 6, 7, 8, 9, 10))
show("os.stat_result (structseq) in", lambda: ids(Group.objects.filter(id__in=st)))
q = Group.objects.all().query
show("resolve typing.NamedTuple type", lambda: type(q.resolve_lookup_value(TypedRange(1, 2), set(), True)).__name__)
show("resolve MyList type", lambda: type(q.resolve_lookup_value(MyList([1, 2]), set(), True)).__name__)
show("resolve structseq type", lambda: type(q.resolve_lookup_value(time.gmtime(0), set(), True)).__name__)
