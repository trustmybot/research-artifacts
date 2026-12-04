from django.db import models


class Master(models.Model):
    name = models.CharField(max_length=20)


class SRManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().select_related("master")


class TagNN(models.Model):
    name = models.CharField(max_length=20)
    master = models.ForeignKey(Master, models.CASCADE)
    objects = SRManager()


class TagNull(models.Model):
    name = models.CharField(max_length=20)
    master = models.ForeignKey(Master, models.SET_NULL, null=True)
    objects = SRManager()


class ActiveManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().select_related("master").filter(active=True)


class TagActive(models.Model):
    name = models.CharField(max_length=20)
    active = models.BooleanField(default=True)
    master = models.ForeignKey(Master, models.SET_NULL, null=True)
    objects = ActiveManager()


class PlainTag(models.Model):
    name = models.CharField(max_length=20)
    master = models.ForeignKey(Master, models.CASCADE)


class NKManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().select_related("master")

    def get_by_natural_key(self, name):
        return self.get(name=name)


class NKTag(models.Model):
    name = models.CharField(max_length=20, unique=True)
    master = models.ForeignKey(Master, models.CASCADE)
    objects = NKManager()

    def natural_key(self):
        return (self.name,)


class Parent(models.Model):
    name = models.CharField(max_length=20)
    nn = models.ManyToManyField(TagNN)
    nl = models.ManyToManyField(TagNull)
    act = models.ManyToManyField(TagActive)
    plain = models.ManyToManyField(PlainTag)
    nk = models.ManyToManyField(NKTag)
