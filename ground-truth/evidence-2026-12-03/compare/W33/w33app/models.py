from django.db import models


class Both(models.Model):
    f1 = models.CharField(max_length=10)
    f2 = models.CharField(max_length=10)

    class Meta:
        unique_together = [('f1', 'f2')]
        index_together = [('f1', 'f2')]


class Plain(models.Model):
    f1 = models.CharField(max_length=10)
    f2 = models.CharField(max_length=10)
