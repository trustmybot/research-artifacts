import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
)
django.setup()

from django.db import connection, models


class Target(models.Model):
    class Meta:
        app_label = "auth"


class Host(models.Model):
    name = models.CharField(max_length=10)

    class Meta:
        app_label = "auth"


class UniqueOverride(models.CharField):
    @property
    def unique(self):
        return True


with connection.schema_editor() as ed:
    ed.create_model(Target)
    ed.create_model(Host)
Target.objects.create()
Host.objects.create(name="a")
Host.objects.create(name="b")

cases = [
    ("uuid_unique_null", lambda: models.UUIDField(null=True, unique=True)),
    ("email_unique_null", lambda: models.EmailField(null=True, unique=True)),
    ("o2o_null_ondelete_setnull", lambda: models.OneToOneField(Target, models.SET_NULL, null=True, related_name="+")),
    ("custom_unique_property", lambda: UniqueOverride(max_length=5, null=True)),
    ("char_null_db_index", lambda: models.CharField(max_length=5, null=True, db_index=True)),
]
for i, (label, mk) in enumerate(cases):
    f = mk()
    f.set_attributes_from_name("f%d" % i)
    f.model = Host
    try:
        with connection.schema_editor() as ed:
            ed.add_field(Host, f)
        with connection.cursor() as c:
            cons = connection.introspection.get_constraints(c, Host._meta.db_table)
        u = sum(1 for k, v in cons.items() if v["unique"] and v["columns"] == [f.column])
        print("PROBE %s: ok uniques=%d" % (label, u))
    except Exception as e:
        print("PROBE %s: %s: %s" % (label, type(e).__name__, e))
