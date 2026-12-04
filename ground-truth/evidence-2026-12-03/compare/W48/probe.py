import datetime
from decimal import Decimal

import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection, models
from django.db.models import F, Sum, Avg, Window
from django.db.models.functions import Lag


class LagTest(models.Model):
    modified = models.DateField()
    data = models.FloatField()
    amount = models.DecimalField(decimal_places=4, max_digits=7)
    grp = models.IntegerField(default=0)

    class Meta:
        app_label = 'probe'


with connection.schema_editor() as e:
    e.create_model(LagTest)
d = datetime.date(2020, 1, 1)
for i, a in enumerate(['1.5000', '2.2500', '3.0000', '0.1000']):
    LagTest.objects.create(modified=d, data=1.0, amount=Decimal(a), grp=i % 2)


def run(label, fn):
    try:
        print(label, '->', fn())
    except Exception as exc:
        print(label, '-> %s: %s' % (type(exc).__name__, exc))


w = Window(expression=Lag('amount', 1), partition_by=[F('modified')], order_by=F('id').asc())
run('Lag window values', lambda: [r.w for r in LagTest.objects.annotate(w=w).order_by('id')])
run('Lag window SQL', lambda: str(LagTest.objects.annotate(w=w).query).split('"amount", ')[-1].split(' FROM')[0])
run('Sum per grp filter total__gt=2', lambda: list(LagTest.objects.values('grp').annotate(total=Sum('amount')).filter(total__gt=Decimal('2')).values_list('grp', 'total')))
run('Sum SQL', lambda: str(LagTest.objects.values('grp').annotate(total=Sum('amount')).query).split('SELECT ')[1].split(' FROM')[0])
run('aggregate Avg', lambda: LagTest.objects.aggregate(a=Avg('amount')))
run('Window Sum filter-free values', lambda: [r.s for r in LagTest.objects.annotate(s=Window(Sum('amount'), partition_by=[F('grp')])).order_by('id')])
