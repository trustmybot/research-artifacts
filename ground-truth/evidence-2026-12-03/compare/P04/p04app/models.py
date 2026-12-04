from django.db import models


class Author(models.Model):
    name = models.CharField(max_length=10)


class Publisher(models.Model):
    code = models.CharField(max_length=10, unique=True)


class Book(models.Model):
    name = models.CharField(max_length=10)
    authors = models.ManyToManyField(Author)
    publisher = models.ForeignKey(Publisher, models.CASCADE, to_field='code', null=True)


class Place(models.Model):
    name = models.CharField(max_length=10)


class Restaurant(models.Model):
    place = models.OneToOneField(Place, models.CASCADE, primary_key=True)
    stars = models.IntegerField(default=0)
