import django
from django.conf import settings
settings.configure(INSTALLED_APPS=["w06app"], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django.db import connection
from django.db.models import Q, CheckConstraint, UniqueConstraint
from django.core.exceptions import ValidationError
from w06app.models import Thing, CodedCheck
with connection.schema_editor() as se:
    se.create_model(Thing)
Thing.objects.create(n=1, m=5)
c = Thing._meta.constraints[0]
try:
    c.validate(Thing, Thing(n=-1, m=1))
except ValidationError as e:
    print("1 subclass class-level code -> code=%r" % e.code)
u = Thing._meta.constraints[1]
try:
    u.validate(Thing, Thing(n=1, m=5))
except ValidationError as e:
    print("2 UniqueConstraint(fields) with violation_error_code -> code=%r msg=%r" % (e.code, e.message))
print("3 repr:", repr(CheckConstraint(check=Q(n__gte=0), name="c", violation_error_code="code1", violation_error_message="msg1")))
print("4 deconstruct subclass:", CodedCheck(check=Q(n__gte=0), name="x").deconstruct()[2])
