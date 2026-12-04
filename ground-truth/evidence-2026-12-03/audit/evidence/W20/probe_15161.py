import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()

from django.db import models
from django.db.migrations.writer import MigrationWriter
from django.db.models import F, Q, Value
from django.db.models.expressions import Col, RawSQL, Star


def run(label, fn):
    try:
        print('%-55s OK %r' % (label, fn()))
    except (ValueError, TypeError, AttributeError, ImportError) as e:
        print('%-55s %s: %s' % (label, type(e).__name__, e))


run("RawSQL('SELECT 1', []).deconstruct()", lambda: RawSQL('SELECT 1', []).deconstruct())
run("(F('a') + 1).deconstruct()", lambda: (F('a') + 1).deconstruct())
run("Star().deconstruct()", lambda: Star().deconstruct())
run("Value(1).deconstruct()", lambda: Value(1).deconstruct())
run("serialize CheckConstraint(Q(a__gt=F('b') + 1))", lambda: MigrationWriter.serialize(models.CheckConstraint(check=Q(a__gt=F('b') + 1), name='c'))[0])
run("serialize Index(F('a') + F('b'))", lambda: MigrationWriter.serialize(models.Index(F('a') + F('b'), name='i'))[0])
