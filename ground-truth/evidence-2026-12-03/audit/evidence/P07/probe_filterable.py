"""check_filterable through QuerySet.filter/exclude on SQLite: model instances, expressions, duck-typed expressions."""
import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection, models
from django.db.models import F, OuterRef, Q, Subquery, Value, Window, Exists
from django.db.models.functions import RowNumber, Lower

class MetaType(models.Model):
    label = models.CharField(max_length=20)
    filterable = models.BooleanField(default=False)
    class Meta:
        app_label = 'probe'

class MetaData(models.Model):
    value = models.CharField(max_length=20)
    metadata_type = models.ForeignKey(MetaType, models.CASCADE)
    class Meta:
        app_label = 'probe'

class PropType(models.Model):
    label = models.CharField(max_length=20)
    @property
    def filterable(self):
        return False
    class Meta:
        app_label = 'probe'

with connection.schema_editor() as ed:
    for m in (MetaType, MetaData, PropType):
        ed.create_model(m)
t = MetaType.objects.create(label='brand', filterable=False)
t2 = MetaType.objects.create(label='other', filterable=True)
MetaData.objects.create(value='Dark Vador', metadata_type=t)
MetaData.objects.create(value='Luke', metadata_type=t2)

class DuckExpr:
    """Expression-like object (not a BaseExpression subclass) declaring filterable=False."""
    filterable = False
    contains_aggregate = False
    def resolve_expression(self, *args, **kwargs):
        return Value('brand')

class DuckExprTrue(DuckExpr):
    filterable = True

CASES = [
    ('issue: filter(fk=instance with filterable=False)', lambda: MetaData.objects.filter(value='Dark Vador', metadata_type=t)),
    ('filter(fk__in=[instance])', lambda: MetaData.objects.filter(metadata_type__in=[t])),
    ('exclude(fk=instance)', lambda: MetaData.objects.exclude(metadata_type=t)),
    ('filter(Q(fk=instance))', lambda: MetaData.objects.filter(Q(metadata_type=t) | Q(value='Luke'))),
    ('filter(fk=instance with filterable=True)', lambda: MetaData.objects.filter(metadata_type=t2)),
    ('filter(filterable=False) field on model', lambda: MetaType.objects.filter(filterable=False)),
    ('filter(filterable=F(filterable))', lambda: MetaType.objects.filter(filterable=F('filterable'))),
    ('filter(pk=instance with filterable property)', lambda: PropType.objects.filter(pk=PropType.objects.create(label='p'))),
    ('filter(fk__in=Subquery)', lambda: MetaData.objects.filter(metadata_type__in=Subquery(MetaType.objects.filter(filterable=False).values('pk')))),
    ('filter(fk__in=QuerySet)', lambda: MetaData.objects.filter(metadata_type__in=MetaType.objects.filter(label='brand'))),
    ('filter(Exists(...))', lambda: MetaType.objects.filter(Exists(MetaData.objects.filter(metadata_type=OuterRef('pk'))))),
    ('filter(id=Window(RowNumber()))', lambda: MetaType.objects.filter(id=Window(expression=RowNumber()))),
    ('annotate(rn=Window).filter(rn=1)', lambda: MetaType.objects.annotate(rn=Window(expression=RowNumber())).filter(rn=1)),
    ('filter(label=Lower(Window...)) nested', lambda: MetaType.objects.filter(label=Lower(Window(expression=RowNumber())))),
    ('filter(label=DuckExpr()) filterable=False, not BaseExpression', lambda: MetaType.objects.filter(label=DuckExpr())),
    ('filter(label=DuckExprTrue()) filterable=True', lambda: MetaType.objects.filter(label=DuckExprTrue())),
]
for name, qs in CASES:
    try:
        print('%-62s %s' % (name, [str(o) for o in qs()]))
    except Exception as e:
        print('%-62s %s: %s' % (name, type(e).__name__, str(e).splitlines()[0][:90]))
