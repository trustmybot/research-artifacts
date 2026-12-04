import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django.db import DatabaseError, connection, models
from django.db.models import Value


class Pub(models.Model):
    name = models.CharField(max_length=20)
    num_awards = models.IntegerField()

    class Meta:
        app_label = "auth"


class Bk(models.Model):
    name = models.CharField(max_length=20)
    pages = models.IntegerField()
    publisher = models.ForeignKey(Pub, models.CASCADE)

    class Meta:
        app_label = "auth"


class Tgt(models.Model):
    code = models.CharField(max_length=5, unique=True)

    class Meta:
        app_label = "auth"


class Kid(models.Model):
    parent = models.ForeignKey(Tgt, models.CASCADE, to_field="code")

    class Meta:
        app_label = "auth"


with connection.schema_editor() as ed:
    for m in (Pub, Bk, Tgt, Kid):
        ed.create_model(m)

p = [Pub.objects.create(name=n, num_awards=a) for n, a in [("P1", 1), ("P2", 3), ("P3", 7), ("P4", 0), ("P5", 2)]]
for i, (pub, pages) in enumerate([(p[1], 500), (p[1], 100), (p[2], 600), (p[0], 300), (p[0], 450), (p[2], 50)]):
    Bk.objects.create(name="b%d" % i, pages=pages, publisher=pub)
for c in ["C1", "C2", "C3"]:
    Kid.objects.create(parent=Tgt.objects.create(code=c))


def run(label, fn):
    try:
        print(label, "->", fn())
    except DatabaseError as e:
        print(label, "-> EXC", type(e).__name__, e)


def names(qs):
    return sorted(qs.values_list("name", flat=True))


run("I1 issue: Pub.filter(bk__in=Bk.filter(pages__gt=400).annotate().alias()) (expect P1 P2 P3)", lambda: names(Pub.objects.filter(bk__in=Bk.objects.filter(pages__gt=400).annotate(a=Value(1)).alias(b=Value(1))).distinct()))
run("I2 pk__in=Pub.annotate().alias() (expect P2 P3)", lambda: names(Pub.objects.filter(pk__in=Pub.objects.filter(num_awards__gt=2).annotate(a=Value(1)).alias(b=Value(1)))))
run("R1 pk__in=Bk.alias(x).values('publisher') (expect P1 P2 P3)", lambda: names(Pub.objects.filter(pk__in=Bk.objects.alias(x=Value(1)).values("publisher"))))
run("R2 name__in=Bk.alias(x).values('publisher__name') (expect P1 P2 P3)", lambda: names(Pub.objects.filter(name__in=Bk.objects.alias(x=Value(1)).values("publisher__name"))))
run("R3 pk__in=Bk.annotate(a).values('publisher_id') (expect P1 P2 P3)", lambda: names(Pub.objects.filter(pk__in=Bk.objects.annotate(a=Value(1)).values("publisher_id"))))
run("R4 num_awards__in=Pub.filter(gte 2).annotate().alias().values('num_awards') (expect P2 P3 P5)", lambda: names(Pub.objects.filter(num_awards__in=Pub.objects.filter(num_awards__gte=2).annotate(d=Value(1)).alias(e=Value(2)).values("num_awards"))))
run("R5 to_field FK: Kid.filter(parent__in=Tgt.filter(code in C1,C3).annotate().alias()) (expect C1 C3)", lambda: sorted(Kid.objects.filter(parent__in=Tgt.objects.filter(code__in=["C1", "C3"]).annotate(d=Value(1)).alias(e=Value(2))).values_list("parent__code", flat=True)))
