from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from model_inheritance.models import ItalianRestaurant, Place

from .models import Congressman, Politician, Senator


class Probe(TestCase):
    def report(self, label, **kw):
        print("\nPROBE %s: %s" % (label, kw))

    def test_issue_direct_second_parent(self):
        Politician.objects.create(title="plain")
        Congressman.objects.create(name="A", state="PA", title="c1")
        n = Congressman.objects.update(title="x")
        self.report("Congressman.update(title) [issue case]", returned=n,
                    politicians=sorted(Politician.objects.values_list("title", flat=True)))

    def test_grandparent_only(self):
        Politician.objects.create(title="plain")
        Senator.objects.create(name="S", state="NY", title="s1")
        n = Senator.objects.update(title="x")
        self.report("Senator.update(title) [grandparent field]", returned=n,
                    politicians=sorted(Politician.objects.values_list("title", flat=True)))

    def test_grandparent_and_parent(self):
        Politician.objects.create(title="plain")
        Senator.objects.create(name="S", state="NY", title="s1")
        n = Senator.objects.update(title="x", state="CA")
        self.report("Senator.update(title, state) [grandparent + parent]", returned=n,
                    politicians=sorted(Politician.objects.values_list("title", flat=True)),
                    senator=list(Senator.objects.values_list("title", "state")))

    def test_single_inheritance_grandparent(self):
        Place.objects.create(name="unrelated", address="a")
        ir = ItalianRestaurant.objects.create(name="ir", address="b")
        n = ItalianRestaurant.objects.filter(pk=ir.pk).update(name="new")
        self.report("ItalianRestaurant.filter(pk).update(name) [plain MTI grandparent]", returned=n,
                    places=sorted(Place.objects.values_list("name", flat=True)))

    def test_single_inheritance_grandparent_and_parent(self):
        Place.objects.create(name="unrelated", address="a")
        ir = ItalianRestaurant.objects.create(name="ir", address="b")
        n = ItalianRestaurant.objects.filter(pk=ir.pk).update(name="new", serves_pizza=True)
        ir.refresh_from_db()
        self.report("ItalianRestaurant.filter(pk).update(name, serves_pizza)", returned=n,
                    places=sorted(Place.objects.values_list("name", flat=True)),
                    ir=(ir.name, ir.serves_pizza))

    def test_query_count_issue_case(self):
        Congressman.objects.create(name="A", state="PA", title="c1")
        with CaptureQueriesContext(connection) as ctx:
            Congressman.objects.update(title="x", name="B", state="NY")
        self.report("Congressman.update(title, name, state) query count", queries=len(ctx.captured_queries),
                    sql=[q["sql"][:70] for q in ctx.captured_queries])
