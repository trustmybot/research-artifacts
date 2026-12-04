import uuid

from django.db import models


class Item(models.Model):
    uid = models.AutoField(primary_key=True, editable=False)
    f = models.BooleanField(default=False)


class Derived(Item):
    pass


class Tagged(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4)
    name = models.CharField(max_length=10)


class Person(models.Model):
    name = models.CharField(max_length=100)


class Politician(models.Model):
    politician_id = models.AutoField(primary_key=True)
    title = models.CharField(max_length=50)


class Congressman(Person, Politician):
    state = models.CharField(max_length=2)
