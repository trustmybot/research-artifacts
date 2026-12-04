import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['p07app'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import NotSupportedError, connection
from django.db.models import Value
from p07app.models import ProductMetaData, ProductMetaDataType

with connection.schema_editor() as ed:
    ed.create_model(ProductMetaDataType)
    ed.create_model(ProductMetaData)
t = ProductMetaDataType.objects.create(label='brand', filterable=False)
ProductMetaData.objects.create(value='Dark Vador', metadata_type=t)


class DuckExpression:
    filterable = False

    def resolve_expression(self, *args, **kwargs):
        return self

    def as_sql(self, compiler, connection):
        return '%s', ['Dark Vador']


for label, fn in [
    ('1 issue: filter(metadata_type=<instance with filterable=False>)', lambda: ProductMetaData.objects.filter(value='Dark Vador', metadata_type=t).count()),
    ('2 filter(value=<non-BaseExpression object with resolve_expression and filterable=False>)', lambda: ProductMetaData.objects.filter(value=DuckExpression()).count()),
]:
    try:
        print(label, '->', fn())
    except NotSupportedError as e:
        print(label, '-> NotSupportedError', e)
