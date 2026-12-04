"""Only reachable gold/candidate divergence: a duck-typed expression (not a BaseExpression subclass) that stays itself after resolve_expression and declares filterable=False."""
import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection, models

class MetaType(models.Model):
    label = models.CharField(max_length=20)
    class Meta:
        app_label = 'probe'

with connection.schema_editor() as ed:
    ed.create_model(MetaType)
MetaType.objects.create(label='brand')

class DuckSelf:
    contains_aggregate = False
    contains_over_clause = False
    def __init__(self, filterable):
        self.filterable = filterable
    def resolve_expression(self, *args, **kwargs):
        return self
    def as_sql(self, compiler, connection):
        return "'brand'", []

for flag in (False, True):
    try:
        print('filterable=%s' % flag, [o.label for o in MetaType.objects.filter(label=DuckSelf(flag))])
    except Exception as e:
        print('filterable=%s' % flag, '%s: %s' % (type(e).__name__, e))
