from django.db import DatabaseError
from django.db.models import Case, F, FilteredRelation, Q, When
from django.test import TestCase

from .models import Author, Book, Editor


class Probe(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.alice = Author.objects.create(name="Alice")
        cls.jane = Author.objects.create(name="Jane")
        ed_x = Editor.objects.create(name="x")
        ed_y = Editor.objects.create(name="y")
        Book.objects.create(title="poem book", author=cls.alice, editor=ed_x)
        Book.objects.create(title="richard book", author=cls.alice, editor=ed_y)
        Book.objects.create(title="Jane story", author=cls.jane, editor=ed_x)

    def run_qs(self, label, build):
        try:
            print("\nPROBE %s -> %r" % (label, list(build())))
        except DatabaseError as e:
            print("\nPROBE %s -> %s: %s" % (label, type(e).__name__, e))

    def test_reverse_fk_filter_both(self):
        self.run_qs(
            "reverse FK, filter(fp__title, fr__title) [expect ['Alice']]",
            lambda: Author.objects.alias(
                fp=FilteredRelation("book", condition=Q(book__title__icontains="poem")),
                fr=FilteredRelation("book", condition=Q(book__title__icontains="richard")),
            ).filter(fp__title__icontains="poem", fr__title__icontains="richard").values_list("name", flat=True),
        )

    def test_reverse_fk_isnull(self):
        self.run_qs(
            "reverse FK, filter(alice__isnull=True, jane__isnull=False) [expect ['Jane']]",
            lambda: Author.objects.annotate(
                alice=FilteredRelation("book", condition=Q(book__title__contains="poem")),
                jane=FilteredRelation("book", condition=Q(book__title__icontains="jane")),
            ).filter(alice__isnull=True, jane__isnull=False).values_list("name", flat=True),
        )

    def test_issue_shape_case_when(self):
        self.run_qs(
            "issue shape: alias x2 on book__editor + Case/When fallback [expect Alice->y? per author rows]",
            lambda: Author.objects.alias(
                ed_y=FilteredRelation("book__editor", condition=Q(book__editor__name="y")),
                ed_x=FilteredRelation("book__editor", condition=Q(book__editor__name="x")),
                y_name=F("ed_y__name"),
            ).annotate(
                final=Case(When(y_name__isnull=True, then=F("ed_x__name")), default=F("y_name"))
            ).values_list("name", "final").order_by("name", "final").distinct(),
        )

    def test_nested_annotate_both(self):
        self.run_qs(
            "nested book__editor x2, annotate both names",
            lambda: Author.objects.alias(
                a=FilteredRelation("book__editor", condition=Q(book__editor__name="x")),
                b=FilteredRelation("book__editor", condition=Q(book__editor__name="y")),
            ).annotate(an=F("a__name"), bn=F("b__name")).values_list("name", "an", "bn").order_by("name", "an", "bn"),
        )
