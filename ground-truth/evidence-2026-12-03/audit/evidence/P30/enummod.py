import enum

from django.utils.translation import gettext_lazy as _


class Status(enum.Enum):
    GOOD = _('Good')
    BAD = _('Bad')

    def __str__(self):
        return self.name


class LocalFlag(enum.IntFlag):
    A = 1
    B = 2


class PlainFlag(enum.Flag):
    R = 1
    W = 2


class Uni(enum.Enum):
    ÜBER = 1
    café = 2


class Quote(enum.Enum):
    A = 1


class WithAlias(enum.Enum):
    A = 'x'
    ALIAS = 'x'
