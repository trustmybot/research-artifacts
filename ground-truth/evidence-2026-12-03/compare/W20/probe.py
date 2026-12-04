import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=[],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

import datetime

from django.db import models
from django.db.migrations.writer import MigrationWriter
from django.db.models import F, Value
from django.db.models.expressions import (
    Col, Expression, ExpressionList, OrderByList, RawSQL, Ref, Star,
)
from django.db.models.functions import Lower

cases = [
    ("F('a')+1", lambda: F("a") + 1),
    ("F('d')+timedelta (DurationExpression via resolve skipped)", lambda: F("d") + Value(datetime.timedelta(1))),
    ("Expression()", lambda: Expression()),
    ("OuterRef('a')", lambda: models.OuterRef("a")),
    ("RawSQL('1', [])", lambda: RawSQL("1", [])),
    ("Star()", lambda: Star()),
    ("Ref('x', Value(1))", lambda: Ref("x", Value(1))),
    ("ExpressionList(F('a'))", lambda: ExpressionList(F("a"))),
    ("OrderByList(F('a'))", lambda: OrderByList(F("a"))),
    ("Window(Sum(a))", lambda: models.Window(models.Sum("a"))),
    ("RowRange(-1, 1)", lambda: models.RowRange(-1, 1)),
    ("ValueRange(-1, 1)", lambda: models.ValueRange(-1, 1)),
    ("Func(F('a'))", lambda: models.Func(F("a"))),
    ("Lower(F('a')+1)", lambda: Lower(F("a") + 1)),
    ("Index(F('a')+1)", lambda: models.Index(F("a") + 1, name="idx")),
    ("CheckConstraint(Q(a__gt=F('b')+1))", lambda: models.CheckConstraint(check=models.Q(a__gt=F("b") + 1), name="c")),
]

for label, mk in cases:
    obj = mk()
    try:
        d = obj.deconstruct()[0]
    except (ValueError, AttributeError, TypeError) as e:
        d = "EXC %s: %s" % (type(e).__name__, str(e).splitlines()[0])
    try:
        s, imports = MigrationWriter.serialize(obj)
        ser = s
    except (ValueError, AttributeError, TypeError) as e:
        ser = "EXC %s: %s" % (type(e).__name__, str(e).splitlines()[0])
    print("%-40s deconstruct=%s | serialize=%s" % (label, d, ser))
