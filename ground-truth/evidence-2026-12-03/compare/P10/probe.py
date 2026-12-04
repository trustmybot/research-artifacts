import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import models
from django.db.migrations.writer import MigrationWriter


class Outer:
    class Inner(models.CharField):
        pass


def make_local():
    class Local:
        pass
    return Local


for label, v in [
    ('nested type', Outer.Inner),
    ('local type', make_local()),
    ('builtin int', int),
    ('builtin NoneType', type(None)),
    ('nested field instance', Outer.Inner(max_length=5)),
]:
    try:
        print(label, '->', MigrationWriter.serialize(v))
    except Exception as e:
        print(label, '-> ERROR', type(e).__name__, e)
