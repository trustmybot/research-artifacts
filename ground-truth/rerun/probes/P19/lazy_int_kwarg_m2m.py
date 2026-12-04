import warnings

import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["p19app"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()
warnings.simplefilter("ignore")

from django.db import connection
from django.http import HttpResponse
from django.test import RequestFactory
from django.views.generic import TemplateView

from p19app.models import Author, Book

with connection.schema_editor() as editor:
    editor.create_model(Author)
    editor.create_model(Book)

author = Author.objects.create(name="a")
book = Book.objects.create(title="b")
book.authors.add(author)

CASES = [
    ("Book.objects.filter(authors=kwargs['author_id']).count()", lambda kwargs: Book.objects.filter(authors=kwargs["author_id"]).count()),
    ("Author.objects.filter(book=kwargs['book_id']).count()", lambda kwargs: Author.objects.filter(book=kwargs["book_id"]).count()),
    ("Book.objects.filter(pk=kwargs['book_id']).count()", lambda kwargs: Book.objects.filter(pk=kwargs["book_id"]).count()),
]


class View(TemplateView):
    def get_context_data(self, **kwargs):
        for label, fn in CASES:
            try:
                print("RESULT %s: %r" % (label, fn(kwargs)))
            except Exception as error:
                print("RESULT %s: %s" % (label, type(error).__name__))
        return {}

    def render_to_response(self, context, **response_kwargs):
        return HttpResponse("")


View.as_view()(RequestFactory().get("/"), author_id=author.pk, book_id=book.pk)
