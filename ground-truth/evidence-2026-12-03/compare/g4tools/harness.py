import os
import sys

import django
from django.conf import settings


def setup(installed=(), **extra):
    if not settings.configured:
        settings.configure(
            DEBUG=True,
            DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
            INSTALLED_APPS=['django.contrib.contenttypes', 'django.contrib.auth', *installed],
            USE_TZ=False,
            DEFAULT_AUTO_FIELD='django.db.models.AutoField',
            **extra,
        )
        django.setup()


def create(*models):
    from django.db import connection
    with connection.schema_editor() as editor:
        for m in models:
            editor.create_model(m)


def tree_name():
    import django as d
    return os.path.dirname(os.path.dirname(d.__file__))
