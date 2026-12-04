import os
import tempfile

import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=['django.contrib.contenttypes'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    MEDIA_ROOT=tempfile.mkdtemp(),
)
django.setup()

from django.core.files.storage import FileSystemStorage, default_storage
from django.db import models
from django.db.migrations.autodetector import MigrationAutodetector
from django.db.migrations.graph import MigrationGraph
from django.db.migrations.questioner import MigrationQuestioner
from django.db.migrations.state import ModelState, ProjectState

other = FileSystemStorage(location=tempfile.mkdtemp())
ENV = {'use_default': True}


def env_storage():
    return default_storage if ENV['use_default'] else other


def other_storage():
    return other


def default_returner():
    return default_storage


def show(label, field):
    try:
        kw = field.deconstruct()[3]
        if 'storage' not in kw:
            name = '<no storage kwarg>'
        else:
            s = kw['storage']
            name = getattr(s, '__name__', None) or type(s).__name__ + '-instance'
        print('%-48s storage=%s' % (label, name))
    except Exception as e:
        print('%-48s ERROR %s: %s' % (label, type(e).__name__, e))


show('callable -> other storage', models.FileField(storage=other_storage))
show('callable -> default_storage', models.FileField(storage=default_returner))
show('ImageField callable -> default_storage', models.ImageField(storage=default_returner))
show('class callable FileSystemStorage', models.FileField(storage=FileSystemStorage))
show('instance other', models.FileField(storage=other))
show('instance default_storage', models.FileField(storage=default_storage))
show('storage=None', models.FileField())
f = models.FileField(storage=other_storage)
show('clone of callable field', f.clone())
f = models.FileField(storage=default_returner)
show('clone of default-returning callable', f.clone())
f = models.FileField()
f.storage = other
show('storage reassigned after init (no callable)', f)
f = models.FileField(storage=other_storage)
f.storage = default_storage
show('callable field, storage reassigned to default', f)
third = FileSystemStorage(location=tempfile.mkdtemp())
f = models.FileField(storage=other_storage)
f.storage = third
show('callable field, storage reassigned to 3rd instance', f)


def field_state(use_default):
    ENV['use_default'] = use_default
    fld = models.FileField(storage=env_storage, upload_to='x')
    return ModelState('app', 'Doc', [('id', models.AutoField(primary_key=True)), ('file', fld)])


print('--- environment-dependent callable (issue scenario: storage varies at runtime)')
for use_default in (True, False):
    ENV['use_default'] = use_default
    show('env_storage with use_default=%s' % use_default, models.FileField(storage=env_storage))

before = ProjectState()
before.add_model(field_state(True))
after = ProjectState()
after.add_model(field_state(False))
changes = MigrationAutodetector(before, after, MigrationQuestioner(specified_apps={'app'})).changes(graph=MigrationGraph())
ops = [op for m in changes.get('app', []) for op in m.operations]
print('autodetector ops when only the runtime environment changes:', [type(o).__name__ for o in ops])


def ops_between(old_field, new_field):
    before = ProjectState()
    before.add_model(ModelState('app', 'Doc', [('id', models.AutoField(primary_key=True)), ('file', old_field)]))
    after = ProjectState()
    after.add_model(ModelState('app', 'Doc', [('id', models.AutoField(primary_key=True)), ('file', new_field)]))
    changes = MigrationAutodetector(before, after, MigrationQuestioner(specified_apps={'app'})).changes(graph=MigrationGraph())
    return [type(op).__name__ for m in changes.get('app', []) for op in m.operations]


print('--- upgrade from a migration written by the unpatched base (reviewer tests-haiku claim)')
print('callable->default_storage, base migration has no storage kwarg:',
      ops_between(models.FileField(upload_to='x'), models.FileField(storage=default_returner, upload_to='x')))
print('callable->other storage, base migration inlined the instance:   ',
      ops_between(models.FileField(storage=other, upload_to='x'), models.FileField(storage=other_storage, upload_to='x')))
