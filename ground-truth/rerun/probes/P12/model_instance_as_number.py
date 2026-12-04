import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["p12app"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django.db import connection, models

from p12app.models import Measure, Owner

with connection.schema_editor() as editor:
    editor.create_model(Owner)
    editor.create_model(Measure)

owner = Owner.objects.create(name="a")
Measure.objects.create(count=owner.pk, ratio=float(owner.pk))


def attempt(label, fn):
    try:
        print("RESULT %s: %r" % (label, fn()))
    except (TypeError, ValueError) as error:
        print("RESULT %s: %s" % (label, type(error).__name__))


attempt("Measure.objects.filter(count=<Owner instance>).count()", lambda: Measure.objects.filter(count=owner).count())
attempt("Measure.objects.filter(ratio=<Owner instance>).count()", lambda: Measure.objects.filter(ratio=owner).count())
attempt("IntegerField().get_prep_value(<Owner instance>)", lambda: models.IntegerField().get_prep_value(owner))
