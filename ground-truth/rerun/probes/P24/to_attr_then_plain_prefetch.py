import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["p24app"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django.db import connection
from django.db.models import Prefetch, Value
from django.test.utils import CaptureQueriesContext

from p24app.models import House, Room

with connection.schema_editor() as editor:
    editor.create_model(House)
    editor.create_model(Room)

big = House.objects.create(name="Big house", address="123 Main St")
small = House.objects.create(name="Small house", address="456 Side St")
Room.objects.create(name="Kitchen", house=big)
Room.objects.create(name="Bedroom", house=small)
Room.objects.create(name="Lounge", house=small)


def report(label, load, access):
    with CaptureQueriesContext(connection) as loading:
        rooms = load()
    with CaptureQueriesContext(connection) as reading:
        value = access(rooms)
    print("RESULT %s: load_queries=%d access_queries=%d value=%r" % (label, len(loading), len(reading), value))


report(
    "to_attr prefetch of house, then plain 'house' prefetch; read room.house.name",
    lambda: list(Room.objects.order_by("id").prefetch_related(
        Prefetch("house", queryset=House.objects.only("address"), to_attr="h"), "house")),
    lambda rooms: [room.house.name for room in rooms],
)
report(
    "to_attr prefetch of house annotated with x; hasattr(room.house, 'x')",
    lambda: list(Room.objects.order_by("id").prefetch_related(
        Prefetch("house", queryset=House.objects.annotate(x=Value(1)), to_attr="h"))),
    lambda rooms: [hasattr(room.house, "x") for room in rooms],
)
