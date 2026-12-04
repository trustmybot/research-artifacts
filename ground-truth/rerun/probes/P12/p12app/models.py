from django.db import models


class Owner(models.Model):
    name = models.CharField(max_length=20)


class Measure(models.Model):
    count = models.IntegerField()
    ratio = models.FloatField()
