import enum

from django.db import models


def make_unique_local():
    class OnlyLocal:
        pass
    return OnlyLocal


class Container:
    class Choice(models.TextChoices):
        A = 'a', 'Ay'

    class Size(enum.IntEnum):
        S = 1


class Book(models.Model):
    class Kind(models.IntegerChoices):
        NOVEL = 1

    kind = models.IntegerField(choices=Kind.choices, default=Kind.NOVEL)

    class Meta:
        app_label = 'extra'
