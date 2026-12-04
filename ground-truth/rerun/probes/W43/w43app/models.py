from django.db import models


class Master(models.Model):
    name = models.CharField(max_length=20)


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


class Parent(models.Model):
    name = models.CharField(max_length=20)
    act = models.ManyToManyField(TagActive)
    plain = models.ManyToManyField(PlainTag)
