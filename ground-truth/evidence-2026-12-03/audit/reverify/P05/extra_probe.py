import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
)
django.setup()

from django.core import serializers
from django.db import connection, models


class Owner(models.Model):
    name = models.CharField(max_length=10)

    class Meta:
        app_label = "auth"


class Master(models.Model):
    name = models.CharField(max_length=10)
    owner = models.ForeignKey(Owner, models.CASCADE)

    class Meta:
        app_label = "auth"


class ExtraManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().select_related("master").extra(select={"mname": "auth_master.name"})


class DeepManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().select_related("master__owner")


class SelfManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().select_related("parent_node")


class TagExtra(models.Model):
    master = models.ForeignKey(Master, models.CASCADE)
    objects = ExtraManager()

    class Meta:
        app_label = "auth"


class TagDeep(models.Model):
    master = models.ForeignKey(Master, models.CASCADE)
    objects = DeepManager()

    class Meta:
        app_label = "auth"


class Node(models.Model):
    parent_node = models.ForeignKey("self", models.CASCADE, null=True)
    objects = SelfManager()

    class Meta:
        app_label = "auth"


class Holder(models.Model):
    extra = models.ManyToManyField(TagExtra)
    deep = models.ManyToManyField(TagDeep)
    nodes = models.ManyToManyField(Node)

    class Meta:
        app_label = "auth"


with connection.schema_editor() as ed:
    for m in (Owner, Master, TagExtra, TagDeep, Node, Holder):
        ed.create_model(m)
ow = Owner.objects.create(name="o")
ma = Master.objects.create(name="m", owner=ow)
h = Holder.objects.create()
h.extra.add(TagExtra.objects.create(master=ma))
h.deep.add(TagDeep.objects.create(master=ma))
root = Node.objects.create()
h.nodes.add(Node.objects.create(parent_node=root))

print("related manager extra:", [(t.pk, t.mname) for t in h.extra.all()])
for fmt in ("python", "json", "xml"):
    try:
        out = serializers.serialize(fmt, [h])
        if fmt == "python":
            out = out[0]["fields"]
        print("PROBE %s -> %s" % (fmt, out))
    except Exception as e:
        print("PROBE %s -> EXC %s: %s" % (fmt, type(e).__name__, e))
try:
    print("PROBE python natural keys ->", serializers.serialize("python", [h], use_natural_foreign_keys=True)[0]["fields"])
except Exception as e:
    print("PROBE python natural keys -> EXC %s: %s" % (type(e).__name__, e))
