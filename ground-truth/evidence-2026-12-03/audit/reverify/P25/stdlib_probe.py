"""Search for a standard-library or Django-only value that separates P25 from gold in __in / __range lookups."""
import collections
import enum
import inspect
import os
import sys
import time
import urllib.parse

import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
)
django.setup()

from django.contrib.auth.models import Group
from django.core.management import call_command
from django.db.models import F
from django.utils.functional import SimpleLazyObject

call_command("migrate", verbosity=0, run_syncdb=True)
for i in range(1, 8):
    Group.objects.create(id=i, name="g%d" % i)

Pair = collections.namedtuple("Pair", "lo hi")


class PairEnum(tuple, enum.Enum):
    A = (2, 5)


class NTEnum(Pair, enum.Enum):
    A = (2, 5)


class SubPair(Pair):
    def __new__(cls, lo, hi):
        return super().__new__(cls, lo, hi)


DecimalTuple = __import__("decimal").DecimalTuple

CASES = [
    ("collections.namedtuple range", "id__range", Pair(2, 5)),
    ("namedtuple subclass range", "id__range", SubPair(2, 5)),
    ("namedtuple with F", "id__range", Pair(F("id"), 5)),
    ("urllib SplitResult-like (namedtuple) in", "name__in", urllib.parse.urlsplit("g2://g3/g4?g5#g6")),
    ("inspect.Parameter? -> FullArgSpec namedtuple in", "id__in", inspect.FullArgSpec([], None, None, None, [], None, {})),
    ("decimal.DecimalTuple in", "id__in", DecimalTuple(2, (3,), 4)),
    ("sys.version_info (structseq) in", "id__in", sys.version_info),
    ("sys.flags (structseq) in", "id__in", sys.flags),
    ("os.stat_result in", "id__in", os.stat_result((1, 2, 3, 4, 5, 6, 7, 8, 9, 10))),
    ("time.struct_time in", "id__in", time.gmtime(0)),
    ("os.terminal_size range", "id__range", os.terminal_size((2, 5))),
    ("tuple-mixin Enum member range", "id__range", PairEnum.A),
    ("namedtuple-mixin Enum member range", "id__range", NTEnum.A),
    ("SimpleLazyObject(list) in", "id__in", SimpleLazyObject(lambda: [2, 5])),
    ("SimpleLazyObject(tuple) range", "id__range", SimpleLazyObject(lambda: (2, 5))),
    ("SimpleLazyObject(namedtuple) range", "id__range", SimpleLazyObject(lambda: Pair(2, 5))),
    ("plain list in", "id__in", [2, 5]),
    ("plain tuple range", "id__range", (2, 5)),
]
for label, lookup, value in CASES:
    try:
        out = sorted(Group.objects.filter(**{lookup: value}).values_list("id", flat=True))
    except Exception as exc:  # noqa: BLE001 - record any failure as the probe's outcome
        out = "EXC %s: %s" % (type(exc).__name__, str(exc)[:70])
    print("%-48s %s" % (label, out))
