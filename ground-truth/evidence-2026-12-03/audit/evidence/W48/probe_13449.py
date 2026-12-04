from decimal import Decimal

import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=['django.contrib.contenttypes'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()

from django.db import connection, models
from django.db.models import Avg, F, Sum, Window
from django.db.models.functions import Lag


class T(models.Model):
    grp = models.IntegerField()
    amount = models.DecimalField(max_digits=7, decimal_places=2)

    class Meta:
        app_label = 'probe'


with connection.schema_editor() as editor:
    editor.create_model(T)
for i, a in enumerate(['0.10', '0.20', '0.30', '0.40', '0.50']):
    T.objects.create(grp=i % 2, amount=Decimal(a))


def run(label, fn):
    try:
        print('%-62s %r' % (label, fn()))
    except Exception as e:
        print('%-62s ERROR %s: %s' % (label, type(e).__name__, e))


run('issue query: Lag(amount, 1) over grp', lambda: list(
    T.objects.annotate(w=Window(Lag('amount', 1), partition_by=[F('grp')], order_by=F('id').asc()))
    .order_by('id').values_list('w', flat=True)))
run('Lag(amount, 1, default=Decimal(0))', lambda: list(
    T.objects.annotate(w=Window(Lag('amount', 1, default=Decimal('0')), partition_by=[F('grp')], order_by=F('id').asc()))
    .order_by('id').values_list('w', flat=True)))
run('Window(Sum(amount)) running total', lambda: list(
    T.objects.annotate(w=Window(Sum('amount'), order_by=F('id').asc())).order_by('id').values_list('w', flat=True)))
run('reviewers: values(id).annotate(s=Sum).filter(s__gt=0.25) ids', lambda: sorted(
    T.objects.values('id').annotate(s=Sum('amount')).filter(s__gt=Decimal('0.25')).values_list('id', flat=True)))
run('aggregate Sum(amount)', lambda: T.objects.aggregate(s=Sum('amount')))
run('values(grp).annotate(a=Avg).filter(a__gt=0.25)', lambda: list(
    T.objects.values('grp').annotate(a=Avg('amount')).filter(a__gt=Decimal('0.25')).order_by('grp').values_list('grp', 'a')))
print('SQL of Sum annotation:', str(T.objects.values('id').annotate(s=Sum('amount')).query))
