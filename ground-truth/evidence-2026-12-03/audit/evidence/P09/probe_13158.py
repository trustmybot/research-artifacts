import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.auth", "django.contrib.contenttypes"],
)
django.setup()

from django import forms
from django.contrib.auth.models import Group, User
from django.core.management import call_command

call_command("migrate", verbosity=0)
for i in range(10):
    Group.objects.create(id=i, name="g%d" % i)


def show(label, fn):
    try:
        v = fn()
        if hasattr(v, "__iter__") and not isinstance(v, (str, dict)):
            v = sorted(v) if all(isinstance(x, int) for x in v) else list(v)
        print("%-58s %r" % (label, v))
    except Exception as e:
        print("%-58s EXC %s: %s" % (label, type(e).__name__, e))


def ids(qs):
    return [g.id for g in qs]


A = Group.objects.filter(id__lte=1)
B = Group.objects.filter(id__gte=8)
C = Group.objects.filter(id=5)


def U():
    return A.union(B)


def I():
    return Group.objects.filter(id__lte=5).intersection(Group.objects.filter(id__gte=5))


def D():
    return Group.objects.filter(id__lte=5).difference(Group.objects.filter(id__lte=4))


# every line builds a fresh queryset so no result cache is reused
show("union", lambda: ids(U()))
show("union.none()", lambda: ids(U().none()))
show("original union after .none() on it", lambda: (lambda u: (u.none(), ids(u))[1])(U()))
show("union.none().count()", lambda: U().none().count())
show("union.none().exists()", lambda: U().none().exists())
show("union.none().values_list(flat)", lambda: list(U().none().values_list("id", flat=True)))
show("union[0:0]", lambda: ids(U()[0:0]))
show("union[2:2]", lambda: ids(U()[2:2]))
show("union.values_list(flat)[0:0]", lambda: list(U().values_list("id", flat=True)[0:0]))
show("union[0:0].count()", lambda: U()[0:0].count())
show("union[0:0].exists()", lambda: U()[0:0].exists())
show("union[0:0].first()", lambda: U()[0:0].first())
show("union.order_by('-id')[0:0]", lambda: ids(U().order_by("-id")[0:0]))
show("union(all=True)[0:0]", lambda: ids(A.union(B, all=True)[0:0]))
show("union(all=True).none()", lambda: ids(A.union(B, all=True).none()))
show("3-way union.none()", lambda: ids(A.union(B, C).none()))
show("3-way union[0:0]", lambda: ids(A.union(B, C)[0:0]))
show("intersection", lambda: ids(I()))
show("intersection.none()", lambda: ids(I().none()))
show("intersection[0:0]", lambda: ids(I()[0:0]))
show("difference", lambda: ids(D()))
show("difference.none()", lambda: ids(D().none()))
show("difference[0:0]", lambda: ids(D()[0:0]))
show("a.none().union(b)", lambda: ids(A.none().union(B)))
show("a.none().union(b, c)", lambda: ids(A.none().union(B, C)))
show("a.union(b.none())", lambda: ids(A.union(B.none())))
show("a.union(b.none(), c)", lambda: ids(A.union(B.none(), C)))
show("c.union(union.none())", lambda: ids(C.union(U().none())))
show("a.difference(b.none())", lambda: ids(A.difference(B.none())))
show("filter(id__in=union.none().values('id'))", lambda: ids(Group.objects.filter(id__in=U().none().values("id"))))
show("exclude(id__in=union.none().values('id'))", lambda: ids(Group.objects.exclude(id__in=U().none().values("id"))))
show("filter(id__in=union.values('id')[0:0])", lambda: ids(Group.objects.filter(id__in=U().values("id")[0:0])))
show("union.none().none().none()", lambda: ids(U().none().none().none()))
show("union.none().order_by('-id')", lambda: ids(U().none().order_by("-id")))
show("union.none().first()", lambda: U().none().first())
show("union.order_by('id')[:1] (control)", lambda: ids(U().order_by("id")[:1]))
show("union.order_by('id')[1:3] (control)", lambda: ids(U().order_by("id")[1:3]))

field = forms.ModelMultipleChoiceField(U(), required=False)
show("ModelMultipleChoiceField(union).clean([])", lambda: ids(field.clean([])))
u = User.objects.create(username="x")
u.groups.set(field.clean([]))
show("user.groups after set(clean([]))", lambda: ids(u.groups.all()))
