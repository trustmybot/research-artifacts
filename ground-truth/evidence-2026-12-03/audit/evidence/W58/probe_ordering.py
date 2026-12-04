"""For each ordering string: system check result (Meta.ordering on a fresh model) and runtime order_by on SQLite."""
import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection, models

class Product(models.Model):
    name = models.CharField(max_length=10, null=True)
    parent = models.ForeignKey('self', models.CASCADE, null=True)
    class Meta:
        app_label = 'probe'

class Stock(models.Model):
    test = models.CharField(max_length=10, null=True)
    product = models.ForeignKey(Product, models.CASCADE, null=True)
    class Meta:
        app_label = 'probe'

with connection.schema_editor() as ed:
    ed.create_model(Product)
    ed.create_model(Stock)
p1 = Product.objects.create(name='a')
p2 = Product.objects.create(name='b', parent=p1)
Stock.objects.create(test=None, product=p2)
Stock.objects.create(test='x', product=p1)
Stock.objects.create(test='y', product=None)

ORDERINGS = [
    'test__isnull', '-test__isnull', 'product__parent__isnull', '-product__parent__isnull', 'product__isnull',
    'pk__isnull', 'product__pk__isnull',
    'test__exact__isnull', 'test__isnull__isnull', 'test__exact', 'product__parent__exact', 'test__in',
    'test__nonexistent', 'test__foo__bar', 'nonexistent__isnull', 'product__nonexistent__isnull',
    'test__isnull__foo', 'test__exact__foo',
]
for i, o in enumerate(ORDERINGS):
    Meta = type('Meta', (), {'app_label': 'probe', 'ordering': (o,)})
    M = type('Chk%d' % i, (models.Model,), {
        '__module__': __name__, 'Meta': Meta,
        'test': models.CharField(max_length=10, null=True),
        'product': models.ForeignKey(Product, models.CASCADE, null=True, related_name='+'),
    })
    errs = [e.id for e in M.check() if e.id == 'models.E015']
    try:
        rt = 'ok ' + str(list(Stock.objects.order_by(o).values_list('pk', flat=True)))
    except Exception as e:
        rt = '%s: %s' % (type(e).__name__, str(e).splitlines()[0][:90])
    print('%-32s check E015=%-40s runtime=%s' % (o, errs, rt))

from django.db.models.functions import Lower
from django.test.utils import register_lookup
print('-- with Lower registered as a CharField transform')
with register_lookup(models.CharField, Lower):
    for j, o in enumerate(['test__lower', 'test__lower__isnull', 'test__isnull__lower', 'test__lower__exact__isnull']):
        Meta = type('Meta', (), {'app_label': 'probe', 'ordering': (o,)})
        M = type('ChkL%d' % j, (models.Model,), {'__module__': __name__, 'Meta': Meta,
                 'test': models.CharField(max_length=10, null=True)})
        errs = [e.id for e in M.check() if e.id == 'models.E015']
        try:
            rt = 'ok ' + str(list(Stock.objects.order_by(o).values_list('pk', flat=True)))
        except Exception as e:
            rt = '%s: %s' % (type(e).__name__, str(e).splitlines()[0][:90])
        print('%-32s check E015=%-40s runtime=%s' % (o, errs, rt))
