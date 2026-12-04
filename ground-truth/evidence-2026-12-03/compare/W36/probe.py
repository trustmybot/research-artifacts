import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['w36app'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection
from django.db.models import ExpressionWrapper, IntegerField, OuterRef, Subquery, Sum, Value
from w36app.models import Model, Other

with connection.schema_editor() as ed:
    ed.create_model(Model)
    ed.create_model(Other)
for a, b in [(1, 2), (1, 3), (2, 4)]:
    Model.objects.create(column_a=a, column_b=b)
    Other.objects.create(a=a)


def show(label, qs):
    sql = str(qs.query)
    print(label)
    print('   GROUP BY:', sql.split('GROUP BY', 1)[1] if 'GROUP BY' in sql else None)
    print('   rows:', sorted(qs, key=str))


show('1 issue: ExpressionWrapper(Value(3))', Model.objects.annotate(expr_res=ExpressionWrapper(Value(3), output_field=IntegerField())).values('expr_res', 'column_a').annotate(sum=Sum('column_b')))
sub = Subquery(Other.objects.filter(a=OuterRef('column_a')).values('a')[:1])
show('2 ExpressionWrapper(Subquery)', Model.objects.annotate(w=ExpressionWrapper(sub, output_field=IntegerField())).values('w').annotate(sum=Sum('column_b')))
