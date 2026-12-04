from django.db import models


class Model(models.Model):
    column_a = models.IntegerField()
    column_b = models.IntegerField()


class Other(models.Model):
    a = models.IntegerField()
