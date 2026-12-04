"""Measure the P24 (django-15280, SAGE) efficiency remarks on one tree. Run with PYTHONPATH=<tree>:<this dir>."""
import json
import statistics
import time

import django
from django.conf import settings

settings.configure(
    SECRET_KEY='x',
    INSTALLED_APPS=['m24'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    DEFAULT_AUTO_FIELD='django.db.models.AutoField',
)
django.setup()

from django.db import connection
from django.db.models import Prefetch
from django.test.utils import CaptureQueriesContext

from m24.models import House, Item, Profile, Room, User

with connection.schema_editor() as editor:
    for m in (User, Profile, Item, House, Room):
        editor.create_model(m)

out = {}


def digest(vals):
    import hashlib
    return hashlib.md5(json.dumps(vals).encode()).hexdigest()[:12]


def count(fn):
    with CaptureQueriesContext(connection) as ctx:
        val = fn()
    return len(ctx.captured_queries), val


def reset():
    for m in (Room, House, Item, Profile, User):
        m.objects.all().delete()


# ---- Claim A: inner select_related('user').only(...) on the reverse one-to-one / FK prefetch
reset()
for i in range(3):
    u = User.objects.create(email='u%d@x' % i, kind='k%d' % i)
    Profile.objects.create(full_name='P%d' % i, user=u)
    Item.objects.create(name='I%d' % i, user=u)

n_load, users = count(lambda: list(User.objects.order_by('id').prefetch_related(
    Prefetch('profile', queryset=Profile.objects.select_related('user').only('full_name', 'user__kind')))))
n_acc, val = count(lambda: [u.profile.user.email for u in users])
out['A_o2o_select_related_only'] = dict(load=n_load, access=n_acc, value=val,
                                        identity=[u.profile.user is u for u in users])

n_load, users = count(lambda: list(User.objects.order_by('id').prefetch_related(
    Prefetch('items', queryset=Item.objects.select_related('user').only('name', 'user__kind')))))
n_acc, val = count(lambda: [i.user.email for u in users for i in u.items.all()])
out['A_fk_select_related_only'] = dict(load=n_load, access=n_acc, value=val,
                                       identity=[all(i.user is u for i in u.items.all()) for u in users])

# ---- Spec scenario (issue 15280): inner prefetch back to the parent with only()
n_load, users = count(lambda: list(User.objects.only('email').order_by('id').prefetch_related(
    Prefetch('profile', queryset=Profile.objects.prefetch_related(
        Prefetch('user', queryset=User.objects.only('kind')))))))
n_acc, val = count(lambda: [u.profile.user.kind for u in users])
out['D_spec_o2o'] = dict(load=n_load, access=n_acc, value=val)

n_load, users = count(lambda: list(User.objects.only('email').order_by('id').prefetch_related(
    Prefetch('items', queryset=Item.objects.prefetch_related(
        Prefetch('user', queryset=User.objects.only('kind')))))))
n_acc, val = count(lambda: [i.user.kind for u in users for i in u.items.all()])
out['D_spec_fk'] = dict(load=n_load, access=n_acc, value=val)


# ---- Claim B: Prefetch('house', only('address'), to_attr='h') then plain 'house'; read room.house.name
def build_rooms(n_houses, rooms_per_house):
    reset()
    for h in range(n_houses):
        house = House.objects.create(name='H%d' % h, address='A%d' % h)
        Room.objects.bulk_create([Room(name='R%d_%d' % (h, r), house=house) for r in range(rooms_per_house)])


for n_houses, per in ((3, 1), (30, 1), (2, 2), (20, 2)):
    build_rooms(n_houses, per)
    n_load, rooms = count(lambda: list(Room.objects.order_by('id').prefetch_related(
        Prefetch('house', queryset=House.objects.only('address'), to_attr='h'), 'house')))
    n_acc, val = count(lambda: [r.house.name for r in rooms])
    out['B_to_attr_then_plain_%dhouses_%drooms' % (n_houses, n_houses * per)] = dict(
        load=n_load, access=n_acc, value_sha=digest(val), value_head=val[:3])

# ---- Claim C: second loop in ForwardManyToOneDescriptor.get_prefetch_queryset (plain forward prefetch)
field = Room._meta.get_field('house')
calls = {'n': 0}
orig = type(field).set_cached_value


def counting(self, instance, value):
    if self is field:
        calls['n'] += 1
    return orig(self, instance, value)


type(field).set_cached_value = counting


def time_prefetch(n_rooms, reps=15):
    build_rooms(n_rooms, 1)
    rooms = list(Room.objects.order_by('id'))
    from django.db.models import prefetch_related_objects
    ts = []
    for _ in range(reps):
        for r in rooms:
            r._state.fields_cache.clear()
            r.__dict__.pop('_prefetched_objects_cache', None)
        calls['n'] = 0
        with CaptureQueriesContext(connection) as ctx:
            t = time.perf_counter()
            prefetch_related_objects(rooms, 'house')
            ts.append(time.perf_counter() - t)
        nq = len(ctx.captured_queries)
    vals = [r.house.name for r in rooms]
    return dict(rooms=n_rooms, queries=nq, set_cached_value_calls_on_room_house=calls['n'],
                median_ms=round(statistics.median(ts) * 1000, 3), value_sha=digest(vals))


out['C_forward_plain_prefetch'] = [time_prefetch(2000, 41), time_prefetch(8000, 41)]
type(field).set_cached_value = orig

print('RESULT ' + json.dumps(out))
