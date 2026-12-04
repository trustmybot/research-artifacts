from django.db import models


class Both(models.Model):
    a = models.IntegerField()
    b = models.IntegerField()

    class Meta:
        index_together = [('a', 'b')]
        unique_together = [('a', 'b')]


class IdxOnly(models.Model):
    a = models.IntegerField()
    b = models.IntegerField()

    class Meta:
        index_together = [('a', 'b')]
