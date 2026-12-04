import os

import django
from django.apps import AppConfig
from django.conf import settings


class TaggingConfig(AppConfig):
    name = "__main__"
    label = "tagging"


settings.configure(
    INSTALLED_APPS=["__main__.TaggingConfig"],
    DATABASES={
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "HOST": os.environ["PGHOST"],
            "PORT": os.environ["PGPORT"],
            "USER": os.environ["PGUSER"],
            "NAME": os.environ["PGDATABASE"],
        }
    },
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
)
django.setup()

from django.core import serializers
from django.core.exceptions import FieldError
from django.db import DatabaseError, connection, models, transaction
from django.test.utils import CaptureQueriesContext


class LockingTagManager(models.Manager):
    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .select_related("master")
            .select_for_update(of=("self", "master"))
        )


class TagMaster(models.Model):
    name = models.CharField(max_length=120)

    def natural_key(self):
        return (self.name,)


class RequiredTag(models.Model):
    objects = LockingTagManager()
    name = models.CharField(max_length=120)
    master = models.ForeignKey(TagMaster, on_delete=models.CASCADE)

    def natural_key(self):
        return (self.name,)


class OptionalTag(models.Model):
    objects = LockingTagManager()
    name = models.CharField(max_length=120)
    master = models.ForeignKey(TagMaster, on_delete=models.SET_NULL, null=True)

    def natural_key(self):
        return (self.name,)


class RequiredOnly(models.Model):
    name = models.CharField(max_length=120)
    tags = models.ManyToManyField(RequiredTag, blank=True)


class OptionalOnly(models.Model):
    name = models.CharField(max_length=120)
    tags = models.ManyToManyField(OptionalTag, blank=True)


MODELS = (TagMaster, RequiredTag, OptionalTag, RequiredOnly, OptionalOnly)
print("server:", connection.cursor().connection.info.server_version, "| Django", django.get_version())
with connection.schema_editor() as editor:
    for model in MODELS:
        editor.create_model(model)
try:
    master = TagMaster.objects.create(name="master")
    with transaction.atomic():
        required = RequiredOnly.objects.create(name="required")
        required.tags.add(RequiredTag.objects.create(name="tag", master=master))
        optional = OptionalOnly.objects.create(name="optional")
        optional.tags.add(OptionalTag.objects.create(name="tag", master=master))

    for label, obj in (("non-null FK master", required), ("nullable FK master", optional)):
        for fmt in ("json", "xml"):
            for natural in (False, True):
                case = "%s | %s | use_natural_foreign_keys=%s" % (label, fmt, natural)
                try:
                    with CaptureQueriesContext(connection) as ctx, transaction.atomic():
                        out = serializers.serialize(fmt, [obj], use_natural_foreign_keys=natural)
                    print(case, "-> OK", " ".join(out.split()))
                    print("    SQL:", ctx.captured_queries[-2]["sql"])
                except (FieldError, DatabaseError) as exc:
                    print(case, "-> %s: %s" % (type(exc).__name__, " ".join(str(exc).split())))
finally:
    with connection.schema_editor() as editor:
        for model in reversed(MODELS):
            editor.delete_model(model)
