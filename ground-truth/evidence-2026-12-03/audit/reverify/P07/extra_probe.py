import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import NotSupportedError, connection, models
from django.db.models import Exists, F, OuterRef, Q
from django.db.models.expressions import RawSQL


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


with connection.schema_editor() as ed:
    ed.create_model(MetaType)
    ed.create_model(MetaData)
t = MetaType.objects.create(label='brand', filterable=False)
t2 = MetaType.objects.create(label='other', filterable=True)
MetaData.objects.create(value='Dark Vador', metadata_type=t)
MetaData.objects.create(value='Luke', metadata_type=t2)

CASES = [
    ('fk__in=QuerySet(filterable=False)', lambda: MetaData.objects.filter(metadata_type__in=MetaType.objects.filter(filterable=False))),
    ('metadata_type__filterable=False', lambda: MetaData.objects.filter(metadata_type__filterable=False)),
    ('filterable=F(filterable)', lambda: MetaType.objects.filter(filterable=F('filterable'))),
    ('Exists(OuterRef) annotate+filter', lambda: MetaType.objects.annotate(h=Exists(MetaData.objects.filter(metadata_type=OuterRef('pk')))).filter(h=True)),
    ('RawSQL rhs', lambda: MetaData.objects.filter(metadata_type=RawSQL('SELECT id FROM probe_metatype WHERE label=%s', ['brand']))),
    ('get(metadata_type=t)', lambda: [MetaData.objects.get(metadata_type=t)]),
    ('Q(metadata_type=t) & ~Q(value=x)', lambda: MetaData.objects.filter(Q(metadata_type=t) & ~Q(value='x'))),
    ('values().filter(fk=t)', lambda: MetaData.objects.values('value').filter(metadata_type=t)),
    ('reverse: MetaType.filter(metadata=md)', lambda: MetaType.objects.filter(metadata=MetaData.objects.get(value='Dark Vador'))),
    ('update where fk=t', lambda: [MetaData.objects.filter(metadata_type=t).update(value='Dark Vador')]),
    ('delete-less count fk=t', lambda: [MetaData.objects.filter(metadata_type=t).count()]),
]
for label, fn in CASES:
    try:
        out = [getattr(o, 'value', getattr(o, 'label', o)) if not isinstance(o, (int, dict)) else o for o in fn()]
    except (NotSupportedError, TypeError, ValueError) as e:
        out = '%s: %s' % (type(e).__name__, e)
    print('%-40s %s' % (label, out))
