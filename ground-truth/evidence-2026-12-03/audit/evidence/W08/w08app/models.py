from django.db import models


class Qux(models.Model):
    bazes = models.ManyToManyField('w08app.Baz', related_name='quxes')


class Baz(models.Model):
    n = models.IntegerField(default=0)


class Foo(models.Model):
    qux = models.ForeignKey('w08app.Qux', models.CASCADE, related_name='foos')
    n = models.IntegerField(default=0)


class Bar(models.Model):
    foo = models.ForeignKey('w08app.Foo', models.CASCADE, related_name='bars')
    another_foo = models.ForeignKey('w08app.Foo', models.CASCADE, related_name='other_bars')
    baz = models.ForeignKey('w08app.Baz', models.CASCADE, related_name='bars')
