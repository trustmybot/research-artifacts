import collections
import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
)
django.setup()

from django.contrib.auth.models import Group, User
from django.core.management import call_command
from django.db import connection
from django.db.models import F, Lookup, CharField

call_command("migrate", verbosity=0, run_syncdb=True)
for n in ["abc", "a", "b", "c", "ab", "xy"]:
    Group.objects.create(name=n)


def show(label, fn):
    try:
        r = fn()
    except Exception as e:
        r = "EXC %s: %s" % (type(e).__name__, e)
    print("%-45s %r" % (label, r))


names = lambda qs: sorted(qs.values_list("name", flat=True))
show("name__in=['abc']", lambda: names(Group.objects.filter(name__in=["abc"])))
show("name__in=('abc',)", lambda: names(Group.objects.filter(name__in=("abc",))))
show("name__in=['ab','xy']", lambda: names(Group.objects.filter(name__in=["ab", "xy"])))
show("name__range=('a','b')", lambda: names(Group.objects.filter(name__range=("a", "b"))))
R = collections.namedtuple("R", "lo hi")
show("name__range=R('a','b')", lambda: names(Group.objects.filter(name__range=R("a", "b"))))
show("name__in=R('abc','xy')", lambda: names(Group.objects.filter(name__in=R("abc", "xy"))))
show("id__in=[pk of abc]", lambda: names(Group.objects.filter(id__in=[Group.objects.get(name="abc").pk])))
show("id__range=[F('id'), 100]", lambda: names(Group.objects.filter(id__range=[F("id"), 100])))
show("name__in=[F('name')]", lambda: names(Group.objects.filter(name__in=[F("name")])))
show("name__in=[]", lambda: names(Group.objects.filter(name__in=[])))
show("name__in=['abc','abc'] single dup", lambda: names(Group.objects.filter(name__in=["abc", "abc"])))


class Itr:
    def __init__(self, v):
        self.v = v

    def __iter__(self):
        return iter([self.v, self.v])


@CharField.register_lookup
class RhsType(Lookup):
    lookup_name = "rhstype"
    prepare_rhs = False

    def as_sql(self, compiler, connection):
        RhsType.seen = type(self.rhs).__name__
        return "1=1", []


def rhs_type(v):
    list(Group.objects.filter(name__rhstype=v))
    return RhsType.seen


show("custom lookup sees rhs type for [1, 2]", lambda: rhs_type([1, 2]))
show("custom lookup sees rhs type for ['x']", lambda: rhs_type(["x"]))
show("custom lookup sees rhs type for (1, 2)", lambda: rhs_type((1, 2)))

q = Group.objects.all().query
show("resolve_lookup_value(['abc'])", lambda: q.resolve_lookup_value(["abc"], set(), True))
show("resolve_lookup_value([1, 2])", lambda: q.resolve_lookup_value([1, 2], set(), True))
show("resolve_lookup_value([5])", lambda: q.resolve_lookup_value([5], set(), True))
show("resolve_lookup_value([[1, 2]])", lambda: q.resolve_lookup_value([[1, 2]], set(), True))
show("resolve_lookup_value(())", lambda: q.resolve_lookup_value((), set(), True))
print("SQL name__in=['abc']:", str(Group.objects.filter(name__in=["abc"]).query))
