import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['probeapp'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection
from django.db.models import Count
from django.db.models.functions import Random, Round
from probeapp.models import Related, Thing

with connection.schema_editor() as e:
    e.create_model(Thing)
    e.create_model(Related)
t = Thing.objects.create()
for _ in range(2):
    Related.objects.create(thing=t)

qs = Thing.objects.annotate(rc=Count('related'))
print("order_by('?'):", list(qs.order_by('?').values('id', 'rc')))
print("order_by(Random().desc()):", list(qs.order_by(Random().desc()).values('id', 'rc')))
print("order_by(Round(Random())):", list(qs.order_by(Round(Random())).values('id', 'rc')))
print("annotate(rnd=Random(), rc=Count) values id,rc:", list(Thing.objects.annotate(rnd=Random(), rc=Count('related')).values('id', 'rc')))
