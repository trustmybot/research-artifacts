from django.contrib.contenttypes.fields import GenericForeignKey, GenericRelation
from django.contrib.contenttypes.models import ContentType
from django.db import models


class Owner(models.Model):
    pass


class A(models.Model):
    owner = models.ForeignKey(Owner, models.CASCADE)


class B(models.Model):
    owner = models.ForeignKey(Owner, models.CASCADE)


class Entry(models.Model):
    a = models.ForeignKey(A, models.CASCADE, null=True)
    b = models.ForeignKey(B, models.CASCADE, null=True)


class Parent(models.Model):
    pass


class Child(models.Model):
    parent = models.ForeignKey(Parent, models.CASCADE)


class Grand(models.Model):
    parent = models.ForeignKey(Parent, models.CASCADE, null=True)
    child = models.ForeignKey(Child, models.CASCADE, null=True)


class Tag(models.Model):
    content_type = models.ForeignKey(ContentType, models.CASCADE)
    object_id = models.PositiveIntegerField()
    obj = GenericForeignKey('content_type', 'object_id')


class Tagged(models.Model):
    tags = GenericRelation(Tag)


class TaggedChild(models.Model):
    tagged = models.ForeignKey(Tagged, models.CASCADE)


class User(models.Model):
    username = models.CharField(max_length=20, unique=True)


class Post(models.Model):
    created_by = models.ForeignKey(User, models.CASCADE, related_name='+')
    updated_by = models.ForeignKey(User, models.CASCADE, related_name='+')
    by_name = models.ForeignKey(User, models.CASCADE, to_field='username', related_name='+', null=True)


class Person(models.Model):
    friends = models.ManyToManyField('self')
