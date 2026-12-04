"""Probe for django__django-11734 (OuterRef in exclude()/~Q()). Copied into tests/queries/ and run with runtests.py."""
from datetime import datetime

from django.core.exceptions import FieldError
from django.db.models import Exists, OuterRef, Q
from django.test import TestCase

from .models import Author, ExtraInfo, Item, NamedCategory, Note, Number, Tag


def outcome(fn):
    try:
        return repr(fn())
    except Exception as e:
        return 'EXCEPTION %s: %s' % (type(e).__name__, e)


class W44Probe(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.c10 = NamedCategory.objects.create(id=10, name='c10')
        cls.c20 = NamedCategory.objects.create(id=20, name='c20')
        cls.t10 = Tag.objects.create(name='t10', category=cls.c10)
        ei = ExtraInfo.objects.create(info='i', value=1)
        author = Author.objects.create(name='a', num=1, extra=ei)
        note = Note.objects.create(note='n', misc='m')
        cls.item = Item.objects.create(id=1, name='one', created=datetime.now(), creator=author, note=note)
        cls.item.tags.add(cls.t10)
        for pk in (10, 20, 30):
            Number.objects.create(id=pk, num=pk)

    def _pks(self, inner):
        qs = Number.objects.annotate(x=Exists(inner)).filter(x=True).order_by('pk')
        return [n.pk for n in qs]

    def test_probe(self):
        print()
        print('data: Numbers 10, 20, 30; one Item (pk=1) tagged only with a tag in category 10')
        print('expected exclude()/~Q(): Numbers whose pk is not a category of some item -> [20, 30]')
        cases = [
            ('filter(tags__category_id=OuterRef(pk))', lambda: Item.objects.filter(tags__category_id=OuterRef('pk'))),
            ('exclude(tags__category_id=OuterRef(pk))', lambda: Item.objects.exclude(tags__category_id=OuterRef('pk'))),
            ('filter(~Q(tags__category_id=OuterRef(pk)))', lambda: Item.objects.filter(~Q(tags__category_id=OuterRef('pk')))),
            ('exclude(tags__category=OuterRef(pk))', lambda: Item.objects.exclude(tags__category=OuterRef('pk'))),
            ('exclude(tags__category_id=OuterRef(num))', lambda: Item.objects.exclude(tags__category_id=OuterRef('num'))),
        ]
        for label, build in cases:
            print('%-48s %s' % (label, outcome(lambda: self._pks(build()))))
        print('SQL exclude():', outcome(lambda: str(Number.objects.annotate(x=Exists(Item.objects.exclude(tags__category_id=OuterRef('pk')))).filter(x=True).query)))
        print('reviewer haiku-medium: bad OuterRef name in filter() ->',
              outcome(lambda: list(Number.objects.annotate(x=Exists(Tag.objects.filter(id=OuterRef('nope')))))))
        print('reviewer haiku-medium: bad OuterRef name in exclude() ->',
              outcome(lambda: list(Number.objects.annotate(x=Exists(Item.objects.exclude(tags__category_id=OuterRef('nope')))))))
