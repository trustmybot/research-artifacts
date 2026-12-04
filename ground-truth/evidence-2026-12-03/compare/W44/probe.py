import os
import sys
from datetime import datetime

import django
from django.conf import settings

tree = os.environ['PYTHONPATH'].split(os.pathsep)[0]
sys.path.insert(0, os.path.join(tree, 'tests'))
settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.contenttypes', 'django.contrib.auth', 'queries'],
)
django.setup()

from django.apps import apps
from django.db import connection
from django.db.models import Exists, OuterRef, Q

with connection.schema_editor() as editor:
    for m in apps.get_models():
        if m._meta.managed and not m._meta.proxy and not m._meta.auto_created:
            editor.create_model(m)

from queries.models import (
    Author, ExtraInfo, Item, Job, JobResponsibilities, NamedCategory, Note,
    Number, Responsibility, Tag,
)

c1, c2, c3 = (NamedCategory.objects.create(name=n) for n in ('c1', 'c2', 'c3'))
t1 = Tag.objects.create(name='t1', category=c1)
t2 = Tag.objects.create(name='t2', category=c2)
ei = ExtraInfo.objects.create(info='i')
au = Author.objects.create(name='a', num=1, extra=ei)
note = Note.objects.create(note='n', misc='m')
i1 = Item.objects.create(name='one', created=datetime.now(), creator=au, note=note)
i1.tags.add(t1, t2)
for c in (c1, c2, c3):
    Number.objects.create(id=c.id, num=c.id)
print('number pks', [c1.id, c2.id, c3.id], 'item pk', i1.pk, 'expected [%d]' % c3.id)


def run(label, fn):
    try:
        print(label, fn())
    except Exception as e:
        print(label, 'ERROR', type(e).__name__, str(e)[:100])


run('exclude', lambda: list(Number.objects.annotate(
    foo=Exists(Item.objects.exclude(tags__category_id=OuterRef('pk')))).filter(foo=True).values_list('pk', flat=True)))
run('~Q', lambda: list(Number.objects.annotate(
    foo=Exists(Item.objects.filter(~Q(tags__category_id=OuterRef('pk'))))).filter(foo=True).values_list('pk', flat=True)))
run('filter', lambda: list(Number.objects.annotate(
    foo=Exists(Item.objects.filter(tags__category_id=OuterRef('pk')))).filter(foo=True).values_list('pk', flat=True)))

j1 = Job.objects.create(name='Manager')
j2 = Job.objects.create(name='Programmer')
r1 = Responsibility.objects.create(description='Playing golf')
r2 = Responsibility.objects.create(description='Programming')
JobResponsibilities.objects.create(job=j1, responsibility=r1)
JobResponsibilities.objects.create(job=j2, responsibility=r2)
qs = JobResponsibilities.objects.filter(Exists(Responsibility.objects.exclude(jobs=OuterRef('job'))))
run('jobresp exclude exists (expect True)', qs.exists)
r1.delete()
run('jobresp after r1.delete (expect False)', qs.exists)
run('outerref on toplevel exclude', lambda: list(Item.objects.exclude(tags__category_id=OuterRef('pk'))))
