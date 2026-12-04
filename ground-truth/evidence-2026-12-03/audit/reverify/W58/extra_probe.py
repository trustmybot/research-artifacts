import datetime

import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.core.exceptions import FieldError
from django.db import connection, models


class J(models.Model):
    data = models.CharField(max_length=10, null=True)
    d = models.DateTimeField(null=True)

    class Meta:
        app_label = 'probe'


with connection.schema_editor() as ed:
    ed.create_model(J)
J.objects.create(data='b', d=datetime.datetime(2020, 1, 2))
J.objects.create(data='a', d=datetime.datetime(2019, 1, 2))
J.objects.create(data=None, d=None)
ORDERINGS = ['d__year', 'd__year__isnull', 'd__date__isnull', 'd__date__year', 'd__year__gt',
             'd__year__exact__isnull', 'data__contains', 'd__isnull', 'd__date__year__isnull']
for i, o in enumerate(ORDERINGS):
    Meta = type('Meta', (), {'app_label': 'probe', 'ordering': (o,)})
    M = type('C%d' % i, (models.Model,), {'__module__': __name__, 'Meta': Meta,
             'data': models.CharField(max_length=10, null=True), 'd': models.DateTimeField(null=True)})
    errs = [e.id for e in M.check() if e.id == 'models.E015']
    try:
        rt = 'ok ' + str(list(J.objects.order_by(o).values_list('pk', flat=True)))
    except (FieldError, TypeError, ValueError) as e:
        rt = '%s: %s' % (type(e).__name__, str(e).splitlines()[0][:80])
    print('%-26s E015=%-30s runtime=%s' % (o, errs, rt))
