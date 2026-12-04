import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=['django.contrib.contenttypes'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()

from django.db import connection, models
from django.db.models import Count, F
from django.db.models.functions import Random


class Thing(models.Model):
    name = models.CharField(max_length=10)

    class Meta:
        app_label = 'contenttypes'


class Related(models.Model):
    thing = models.ForeignKey(Thing, models.CASCADE)

    class Meta:
        app_label = 'contenttypes'


with connection.schema_editor() as editor:
    editor.create_model(Thing)
    editor.create_model(Related)
t1 = Thing.objects.create(name='a')
t2 = Thing.objects.create(name='b')
for _ in range(3):
    Related.objects.create(thing=t1)
Related.objects.create(thing=t2)


def show(label, qs):
    values_rows = sorted((r['id'], r['rc']) for r in qs.values('id', 'rc'))
    instance_rows = sorted((o.id, o.rc) for o in qs) if qs.model is Thing and not qs._fields else None
    sql = str(qs.query)
    group = sql.split('GROUP BY', 1)[1].split(' ORDER BY ')[0] if 'GROUP BY' in sql else ''
    print('%-42s instances=%s values(id,rc)=%s random-in-group-by=%s' % (
        label, instance_rows, values_rows, 'RAND' in group.upper()))


base = Thing.objects.annotate(rc=Count('related'))
show("issue: order_by('?')", base.order_by('?'))
show('order_by(Random())', base.order_by(Random()))
show('order_by(Random().desc())', base.order_by(Random().desc()))
show("order_by('?', 'name')", base.order_by('?', 'name'))
show('annotate(rnd=Random()) no order_by', Thing.objects.annotate(rc=Count('related'), rnd=Random()))
show("annotate(rnd=Random()).order_by('rnd')", Thing.objects.annotate(rc=Count('related'), rnd=Random()).order_by('rnd'))
show('alias(rnd=Random()) order_by(rnd)', Thing.objects.alias(rnd=Random()).annotate(rc=Count('related')).order_by('rnd')) if hasattr(Thing.objects, 'alias') else None
show('order_by(Random() * 2)', base.order_by((Random() * 2).asc()))
show("values('id').annotate(rc).order_by('?')", Thing.objects.values('id').annotate(rc=Count('related')).order_by('?'))
