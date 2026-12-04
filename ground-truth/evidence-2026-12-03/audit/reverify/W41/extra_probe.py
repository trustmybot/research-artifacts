import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
)
django.setup()

from django.db import connection, models
from django.db.models import Prefetch
from django.test.utils import CaptureQueriesContext


class House(models.Model):
    name = models.CharField(max_length=20)
    address = models.CharField(max_length=20)

    class Meta:
        app_label = "auth"


class Room(models.Model):
    name = models.CharField(max_length=20)
    house = models.ForeignKey(House, models.CASCADE, related_name="rooms")

    class Meta:
        app_label = "auth"


with connection.schema_editor() as ed:
    ed.create_model(House)
    ed.create_model(Room)
h1 = House.objects.create(name="Big", address="1 Main")
h2 = House.objects.create(name="Small", address="2 Side")
Room.objects.create(name="K", house=h1)
Room.objects.create(name="B", house=h2)


def show(label, qs):
    hs = list(qs)
    rooms = [r for h in hs for r in h.rooms.all()]
    with CaptureQueriesContext(connection) as c:
        vals = [(r.house.address, sorted(r.house.get_deferred_fields())) for r in rooms]
    print("PROBE %s: access_queries=%d values=%r" % (label, len(c), vals))


show("string_inner_deferred_fields", House.objects.only("name").prefetch_related(
    Prefetch("rooms", queryset=Room.objects.prefetch_related("house"))).order_by("id"))
show("defer_address_string_inner", House.objects.defer("address").prefetch_related(
    Prefetch("rooms", queryset=Room.objects.prefetch_related("house"))).order_by("id"))
show("issue_form_select_related_inner", House.objects.only("name").prefetch_related(
    Prefetch("rooms", queryset=Room.objects.select_related("house"))).order_by("id"))
