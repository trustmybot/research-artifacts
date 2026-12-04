from django.db import connection
from django.db.models import Prefetch, Value
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from .models import House, Room


class AuditProbe(TestCase):
    @classmethod
    def setUpTestData(cls):
        h1 = House.objects.create(name='Big house', address='123 Main St')
        h2 = House.objects.create(name='Small house', address='456 Side St')
        cls.r1 = Room.objects.create(name='Kitchen', house=h1)
        cls.r2 = Room.objects.create(name='Bedroom', house=h2)
        cls.r3 = Room.objects.create(name='Lounge', house=h2)
        h1.main_room = cls.r1
        h1.save()

    def count(self, fn):
        with CaptureQueriesContext(connection) as ctx:
            out = fn()
        return len(ctx.captured_queries), out

    def report(self, label, load, access):
        n_load, objs = self.count(load)
        n_acc, val = self.count(lambda: access(objs))
        print('PROBE %s: load_queries=%d access_queries=%d value=%r' % (label, n_load, n_acc, val))

    def test_issue_case_fk(self):
        self.report(
            'issue_fk_inner_prefetch_only',
            lambda: list(House.objects.only('name').prefetch_related(
                Prefetch('rooms', queryset=Room.objects.prefetch_related(
                    Prefetch('house', queryset=House.objects.only('address'))))).order_by('id')),
            lambda hs: [r.house.address for h in hs for r in h.rooms.all()],
        )

    def test_issue_case_reverse_o2o(self):
        self.report(
            'issue_reverse_o2o_inner_prefetch_only',
            lambda: list(Room.objects.only('name').prefetch_related(
                Prefetch('main_room_of', queryset=House.objects.prefetch_related(
                    Prefetch('main_room', queryset=Room.objects.only('house_id'))))).order_by('id')),
            lambda rs: [r.main_room_of.main_room.house_id for r in rs if hasattr(r, 'main_room_of')],
        )

    def test_to_attr_then_plain(self):
        self.report(
            'to_attr_only_then_plain_house',
            lambda: list(Room.objects.prefetch_related(
                Prefetch('house', queryset=House.objects.only('address'), to_attr='h'), 'house')),
            lambda rs: [r.house.name for r in rs],
        )

    def test_plain_then_to_attr(self):
        self.report(
            'plain_house_then_to_attr_only',
            lambda: list(Room.objects.prefetch_related(
                'house', Prefetch('house', queryset=House.objects.only('address'), to_attr='h'))),
            lambda rs: [r.house.name for r in rs],
        )

    def test_to_attr_alone(self):
        self.report(
            'to_attr_only_alone_access_house_name',
            lambda: list(Room.objects.prefetch_related(
                Prefetch('house', queryset=House.objects.only('address'), to_attr='h'))),
            lambda rs: [(Room.house.is_cached(r), r.house.name) for r in rs],
        )

    def test_to_attr_alone_cached_flag(self):
        self.report(
            'to_attr_alone_is_cached_flags',
            lambda: list(Room.objects.prefetch_related(
                Prefetch('house', queryset=House.objects.only('address'), to_attr='h'))),
            lambda rs: [Room.house.is_cached(r) for r in rs],
        )

    def test_select_related_then_to_attr(self):
        self.report(
            'select_related_house_then_to_attr_only',
            lambda: list(Room.objects.select_related('house').prefetch_related(
                Prefetch('house', queryset=House.objects.only('address'), to_attr='h'))),
            lambda rs: [r.house.name for r in rs],
        )

    def test_to_attr_annotate(self):
        self.report(
            'to_attr_annotate_then_house_has_x',
            lambda: list(Room.objects.prefetch_related(
                Prefetch('house', queryset=House.objects.annotate(x=Value(1)), to_attr='h'))),
            lambda rs: [hasattr(r.house, 'x') for r in rs],
        )

    def test_reverse_o2o_select_related_only(self):
        self.report(
            'reverse_o2o_inner_select_related_only',
            lambda: list(Room.objects.prefetch_related(
                Prefetch('main_room_of', queryset=House.objects.select_related('main_room').only(
                    'name', 'main_room__id'))).order_by('id')),
            lambda rs: [(r.main_room_of.main_room is r, r.main_room_of.main_room.name)
                        for r in rs if hasattr(r, 'main_room_of')],
        )

    def test_reverse_fk_select_related_only(self):
        self.report(
            'reverse_fk_inner_select_related_only',
            lambda: list(House.objects.prefetch_related(
                Prefetch('rooms', queryset=Room.objects.select_related('house').only(
                    'name', 'house__id'))).order_by('id')),
            lambda hs: [(r.house is h, r.house.name) for h in hs for r in h.rooms.all()],
        )

    def test_forward_inner_prefetch_merge(self):
        self.report(
            'forward_fk_custom_qs_with_inner_prefetch',
            lambda: list(Room.objects.prefetch_related(
                Prefetch('house', queryset=House.objects.prefetch_related('rooms')))),
            lambda rs: [len(r.house.rooms.all()) for r in rs],
        )

    def test_forward_plain(self):
        self.report(
            'forward_fk_plain',
            lambda: list(Room.objects.prefetch_related('house')),
            lambda rs: [r.house.name for r in rs],
        )

    def test_forward_o2o_plain(self):
        self.report(
            'forward_o2o_plain_main_room',
            lambda: list(House.objects.prefetch_related('main_room')),
            lambda hs: [h.main_room.name if h.main_room else None for h in hs],
        )

    def test_forward_to_attr_shared_house(self):
        self.report(
            'to_attr_rooms_sharing_house_cached_flags_then_plain_access',
            lambda: list(Room.objects.prefetch_related(
                Prefetch('house', queryset=House.objects.all(), to_attr='h')).order_by('id')),
            lambda rs: [(r.name, Room.house.is_cached(r)) for r in rs],
        )
