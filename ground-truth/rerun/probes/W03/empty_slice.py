import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.auth", "django.contrib.contenttypes"],
)
django.setup()

from django.contrib.auth.models import Group
from django.core.management import call_command

call_command("migrate", verbosity=0)
for i in range(10):
    Group.objects.create(id=i, name="g%d" % i)


def ids(queryset):
    return sorted(group.id for group in queryset)


def show(label, make):
    try:
        print("RESULT %s -> %r" % (label, make()))
    except Exception as error:
        print("RESULT %s -> %s" % (label, type(error).__name__))


def low():
    return Group.objects.filter(id__lte=1)


def high():
    return Group.objects.filter(id__gte=8)


def upto5():
    return Group.objects.filter(id__lte=5)


show("union", lambda: ids(low().union(high())))
show("union.none()", lambda: ids(low().union(high()).none()))
show("union[0:0]", lambda: ids(low().union(high())[0:0]))
show("union[2:2]", lambda: ids(low().union(high())[2:2]))
show("intersection[0:0]", lambda: ids(upto5().intersection(Group.objects.filter(id__gte=5))[0:0]))
show("difference[0:0]", lambda: ids(upto5().difference(Group.objects.filter(id__lte=4))[0:0]))
