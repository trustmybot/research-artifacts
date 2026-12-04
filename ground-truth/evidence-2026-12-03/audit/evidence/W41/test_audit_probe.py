from django.db import connection
from django.db.models import Prefetch
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from .models import House, Room


class AuditProbe(TestCase):
    @classmethod
    def setUpTestData(cls):
        h1 = House.objects.create(name='Big house', address='123 Main St')
        h2 = House.objects.create(name='Small house', address='456 Side St')
        Room.objects.create(name='Kitchen', house=h1)
        Room.objects.create(name='Bedroom', house=h2)
        Room.objects.create(name='Lounge', house=h2)

    def run_case(self, label, qs, access):
        with CaptureQueriesContext(connection) as c1:
            objs = list(qs)
        with CaptureQueriesContext(connection) as c2:
            val = access(objs)
        print('PROBE %s: load_queries=%d access_queries=%d value=%r' % (label, len(c1), len(c2), val))

    def test_failing_test_input(self):
        self.run_case(
            'plain_inner_prefetch_back_to_parent',
            House.objects.only('name').prefetch_related(
                Prefetch('rooms', queryset=Room.objects.prefetch_related('house'))).order_by('id'),
            lambda hs: [r.house.address for h in hs for r in h.rooms.all()],
        )

    def test_issue_input(self):
        self.run_case(
            'issue_custom_inner_prefetch',
            House.objects.only('name').prefetch_related(
                Prefetch('rooms', queryset=Room.objects.prefetch_related(
                    Prefetch('house', queryset=House.objects.only('address'))))).order_by('id'),
            lambda hs: [r.house.address for h in hs for r in h.rooms.all()],
        )

    def test_deeper_nested_path(self):
        self.run_case(
            'deeper_nested_house__rooms_custom_qs',
            House.objects.prefetch_related(
                Prefetch('rooms', queryset=Room.objects.prefetch_related(
                    Prefetch('house__rooms', queryset=Room.objects.all())))).order_by('id'),
            lambda hs: [(r.house is h, len(r.house.rooms.all())) for h in hs for r in h.rooms.all()],
        )
