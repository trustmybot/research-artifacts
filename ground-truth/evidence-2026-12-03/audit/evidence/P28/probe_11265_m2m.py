"""Shared-defect check for django__django-11265: exclude() on a FilteredRelation over the
Author.favorite_books many-to-many. Prints SQL and the database error. Run with PYTHONPATH=<tree>."""
import os
import sys
import traceback

TREE = os.environ['PYTHONPATH'].split(os.pathsep)[0]
sys.path.insert(0, os.path.join(TREE, 'tests'))

from django.conf import settings  # noqa: E402

settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.contenttypes', 'filtered_relation'],
)
import django  # noqa: E402

django.setup()
from django.core.management import call_command  # noqa: E402
from django.db.models import FilteredRelation, Q  # noqa: E402

call_command('migrate', run_syncdb=True, verbosity=0)
from filtered_relation.models import Author, Book, Editor  # noqa: E402

ed = Editor.objects.create(name='a')
alice = Author.objects.create(name='Alice')
jane = Author.objects.create(name='Jane')
jb = Book.objects.create(title='The book by Jane', editor=ed, author=jane)
alice.favorite_books.add(jb)

qs = Author.objects.annotate(
    fav_jane=FilteredRelation('favorite_books', condition=Q(favorite_books__title__icontains='jane')),
).exclude(fav_jane__isnull=False)
print('Author.objects.annotate(fav_jane=FilteredRelation("favorite_books", condition=Q(favorite_books__title__icontains="jane"))).exclude(fav_jane__isnull=False)')
print('expected: [Jane]  (Alice has a favourite book whose title contains "jane")')
print('SQL:', qs.query)
try:
    print('rows:', [a.name for a in qs])
except Exception:  # observed outcome is the exception itself
    print('raised:', traceback.format_exc().strip().splitlines()[-1])
