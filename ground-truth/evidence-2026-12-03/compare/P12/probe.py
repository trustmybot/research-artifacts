import django
from django.conf import settings
settings.configure(
    INSTALLED_APPS=['django.contrib.auth', 'django.contrib.contenttypes', 'cmp12app'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()
from django.contrib.auth.models import User
from django.db import connection
from django.db.models import OuterRef, Subquery
from django.utils.functional import SimpleLazyObject
from cmp12app.models import A, B, C, Code, Tag, Measure

with connection.schema_editor() as ed:
    for m in (User._meta.get_field('groups').remote_field.model, User._meta.get_field('user_permissions').remote_field.model):
        pass
from django.core.management import call_command
call_command('migrate', run_syncdb=True, verbosity=0)


def attempt(label, fn):
    try:
        print(label, '->', fn())
    except (TypeError, ValueError) as e:
        print(label, '-> ERROR', type(e).__name__, str(e)[:90])


a = A.objects.create()
u = User.objects.create_user('testuser')
C.objects.create(owner=u)
B.objects.create(a=a)


def issue():
    owner_user = B.objects.filter(a=OuterRef('pk')).annotate(owner_user=Subquery(C.objects.filter(owner=u).values('owner'))).values('owner_user')
    user = SimpleLazyObject(lambda: User.objects.get(username='testuser'))
    return list(A.objects.annotate(owner_user=Subquery(owner_user)).filter(owner_user=user).values_list('pk', flat=True))


attempt('1 issue: filter subquery FK annotation by SimpleLazyObject user', issue)

k = Code.objects.create(code='42')
Code.objects.create(code='Code object 42')
Tag.objects.create(code=k, a=a)


def char_pk():
    sub = Tag.objects.filter(a=OuterRef('pk')).values('code')[:1]
    return list(A.objects.annotate(c=Subquery(sub)).filter(c=k).values_list('c', flat=True))


attempt('2 filter subquery FK-to-CharField-pk annotation by Code instance', char_pk)


def char_pk_sql():
    sub = Tag.objects.filter(a=OuterRef('pk')).values('code')[:1]
    q = A.objects.annotate(c=Subquery(sub)).filter(c=k)
    sql, params = q.query.sql_with_params()
    return params


attempt('2b params', char_pk_sql)

Measure.objects.create(count=u.pk, ratio=float(u.pk))
attempt('3 IntegerField filter by model instance', lambda: Measure.objects.filter(count=u).count())
attempt('4 FloatField filter by model instance', lambda: Measure.objects.filter(ratio=u).count())
attempt('5 int(SimpleLazyObject(lambda: 5))', lambda: int(SimpleLazyObject(lambda: 5)))
attempt('6 float(SimpleLazyObject(lambda: 2))', lambda: float(SimpleLazyObject(lambda: 2)))
attempt('7 IntegerField filter by SimpleLazyObject(int)', lambda: Measure.objects.filter(count=SimpleLazyObject(lambda: u.pk)).count())
