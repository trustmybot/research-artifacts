from django.conf import settings
settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.contenttypes', 'cmpapp'],
)
import django
django.setup()

from django.db import connection
from django.test.utils import CaptureQueriesContext

from cmpapp.models import A, B, C, Entry, User

with connection.schema_editor() as ed:
    for m in (A, B, C, User, Entry):
        ed.create_model(m)


def run(label, fn):
    with CaptureQueriesContext(connection) as ctx:
        try:
            r = fn()
        except (ValueError, TypeError) as e:
            r = '%s: %s' % (type(e).__name__, e)
    deletes = [q['sql'] for q in ctx if q['sql'].startswith('DELETE')]
    print(label, '->', r, '| queries=%d deletes=%d' % (len(ctx), len(deletes)))
    for d in deletes:
        print('    ', d[:170])


a1, a2 = A.objects.create(pk=1), A.objects.create(pk=2)
b1, b2 = B.objects.create(pk=1, a=a1), B.objects.create(pk=2, a=a2)
C.objects.create(a=a1, b=b2)
C.objects.create(a=a2, b=b1)
run('a1.delete() (B pk1 cascades; C rows via a=a1 and via b=b1)', a1.delete)
print('   remaining A', sorted(A.objects.values_list('pk', flat=True)),
      'B', sorted(B.objects.values_list('pk', flat=True)),
      'C', sorted(C.objects.values_list('a_id', 'b_id')))

for n in (10, 600):
    User.objects.all().delete()
    users = [User.objects.create() for _ in range(n)]
    Entry.objects.bulk_create([Entry(created_by=u, updated_by=users[0]) for u in users])
    run('User.objects.all().delete() n=%d' % n, lambda: User.objects.all().delete())
