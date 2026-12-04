import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import IntegrityError, connection, models
from django.test.utils import CaptureQueriesContext


class Reporter(models.Model):
    class Meta:
        app_label = 'probe'


class Order(models.Model):
    id = models.AutoField(primary_key=True, db_column='select')
    reporter = models.ForeignKey(Reporter, models.CASCADE, db_column='where')

    class Meta:
        app_label = 'probe'
        db_table = 'order'


with connection.schema_editor() as e:
    e.create_model(Reporter)
    e.create_model(Order)
r = Reporter.objects.create()
o = Order.objects.create(reporter=r)
with connection.constraint_checks_disabled():
    Order.objects.filter(pk=o.pk).update(reporter_id=99)
for names in (['order'], None):
    with CaptureQueriesContext(connection) as ctx:
        try:
            connection.check_constraints(table_names=names)
            print('check_constraints(%r): no error' % (names,))
        except IntegrityError as exc:
            print('check_constraints(%r): IntegrityError: %s' % (names, exc))
        except Exception as exc:
            print('check_constraints(%r): %s: %s' % (names, type(exc).__name__, exc))
    print('  queries:', len(ctx.captured_queries))
