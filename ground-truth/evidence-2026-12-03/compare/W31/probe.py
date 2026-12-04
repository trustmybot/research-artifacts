import os
import sys

import django
from django.conf import settings

tree = os.environ['PYTHONPATH'].split(os.pathsep)[0]
sys.path.insert(0, os.path.join(tree, 'tests'))
settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.contenttypes', 'filtered_relation'],
)
django.setup()

from django.apps import apps
from django.db import connection
from django.db.models import FilteredRelation, Q
from django.test.utils import CaptureQueriesContext

with connection.schema_editor() as editor:
    for m in apps.get_models():
        editor.create_model(m)

from filtered_relation.models import Author, Book, Borrower, Editor, Reservation

a1 = Author.objects.create(name='Alice')
a2 = Author.objects.create(name='Jane')
a3 = Author.objects.create(name='Bob')
ea = Editor.objects.create(name='a')
eb = Editor.objects.create(name='b')
b1 = Book.objects.create(title='Poem by Alice', editor=ea, author=a1)
b2 = Book.objects.create(title='The book by Jane A', editor=eb, author=a2, state='reserved')
b3 = Book.objects.create(title='The book by Jane B', editor=eb, author=a2, state='rented')
b4 = Book.objects.create(title='The book by Alice', editor=ea, author=a1)
a1.favorite_books.add(b2, b3)
bo = Borrower.objects.create(name='X')
Reservation.objects.create(borrower=bo, book=b1, state='stopped')
Reservation.objects.create(borrower=bo, book=b2, state='new')

FR = FilteredRelation
alice = lambda: Author.objects.annotate(book_alice=FR('book', condition=Q(book__title__iexact='poem by alice')))
cases = {
    'isnull_false': lambda: alice().exclude(book_alice__isnull=False),
    'isnull_true': lambda: alice().exclude(book_alice__isnull=True),
    'title_icontains_alice': lambda: alice().exclude(book_alice__title__icontains='Alice'),
    'editor_name_a': lambda: alice().exclude(book_alice__editor__name='a'),
    'cond_on_editor': lambda: Author.objects.annotate(b=FR('book', condition=Q(book__editor__name='a'))).exclude(b__isnull=False),
    'cond_or': lambda: Author.objects.annotate(b=FR('book', condition=Q(book__title__icontains='poem') | Q(book__state='rented'))).exclude(b__isnull=False),
    'cond_negated': lambda: Author.objects.annotate(b=FR('book', condition=~Q(book__state='available'))).exclude(b__isnull=False),
    'm2m_fav': lambda: Author.objects.annotate(f=FR('favorite_books', condition=Q(favorite_books__title__endswith='A'))).exclude(f__isnull=False),
    'or_with_name': lambda: alice().exclude(Q(book_alice__isnull=False) | Q(name='Jane')),
    'fk_then_m2m': lambda: Book.objects.annotate(au=FR('author', condition=Q(author__name='Alice'))).exclude(au__favorite_books__isnull=False),
    'reservation_state': lambda: Author.objects.annotate(b=FR('book', condition=Q(book__state='reserved'))).exclude(b__reservation__state='new'),
    'reservation_cond': lambda: Book.objects.annotate(r=FR('reservation', condition=Q(reservation__state='new'))).exclude(r__isnull=False),
    'state_val': lambda: Author.objects.annotate(b=FR('book', condition=Q(book__state='rented'))).exclude(b__title__startswith='The'),
}
for name, fn in cases.items():
    try:
        with CaptureQueriesContext(connection) as ctx:
            res = sorted(str(o) for o in fn())
        print(name, res, 'queries=%d' % len(ctx), 'sqllen=%d' % len(ctx[0]['sql']))
    except Exception as e:
        print(name, 'ERROR', type(e).__name__, str(e)[:120])
q = alice().exclude(book_alice__isnull=False)
print('SQL isnull_false:', q.query)
q = alice().exclude(book_alice__title__icontains='Alice')
print('SQL title:', q.query)
