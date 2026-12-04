import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django.core.exceptions import ValidationError
from django.db import connection, models
from django.db.models import F, Q
from django.db.models.functions import Lower


class CodedCheck(models.CheckConstraint):
    violation_error_code = "price_check"


class Product(models.Model):
    name = models.CharField(max_length=20)
    price = models.IntegerField()
    discounted = models.IntegerField()

    class Meta:
        app_label = "auth"
        constraints = [
            CodedCheck(check=Q(price__gt=F("discounted")), name="coded_check"),
            models.UniqueConstraint(fields=["name"], name="uniq_name", violation_error_code="uniq_code"),
            models.UniqueConstraint(Lower("name"), name="uniq_lower", violation_error_code="lower_code"),
        ]


with connection.schema_editor() as ed:
    ed.create_model(Product)
Product.objects.create(name="a", price=5, discounted=1)


def code_of(fn):
    try:
        fn()
    except ValidationError as e:
        return {k: [x.code for x in v] for k, v in e.error_dict.items()} if hasattr(e, "error_dict") else [x.code for x in e.error_list]
    return "no error"


c0 = Product._meta.constraints
print("P1 subclass with class-level violation_error_code, no argument: attr =", repr(c0[0].violation_error_code))
print("P1 validate() code ->", code_of(lambda: c0[0].validate(Product, Product(name="z", price=1, discounted=5))))
print("P2 full_clean() via Meta.constraints (check violated) ->", code_of(lambda: Product(name="z", price=1, discounted=5).full_clean()))
print("P3 subclass instance with explicit code argument ->", code_of(lambda: CodedCheck(check=Q(price__gt=F("discounted")), name="x", violation_error_code="arg").validate(Product, Product(name="z", price=1, discounted=5))))
print("P4 reviewer: UniqueConstraint(fields=['name'], violation_error_code='uniq_code') ->", code_of(lambda: c0[1].validate(Product, Product(name="a", price=5, discounted=1))))
print("P5 UniqueConstraint(Lower('name'), violation_error_code='lower_code') ->", code_of(lambda: c0[2].validate(Product, Product(name="A", price=5, discounted=1))))
print("P6 deconstruct of class-level-code subclass ->", CodedCheck(check=Q(price__gt=0), name="d").deconstruct()[2])
print("P7 plain CheckConstraint without code ->", code_of(lambda: models.CheckConstraint(check=Q(price__gt=F("discounted")), name="p").validate(Product, Product(name="z", price=1, discounted=5))))
print("P8 eq/repr with code:", models.CheckConstraint(check=Q(price__gt=0), name="e", violation_error_code="k") == models.CheckConstraint(check=Q(price__gt=0), name="e", violation_error_code="j"), repr(models.CheckConstraint(check=Q(price__gt=0), name="e", violation_error_code="k")))
