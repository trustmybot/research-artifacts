from django.db import models


class User(models.Model):
    email = models.CharField(max_length=100)
    kind = models.CharField(max_length=10)


class Profile(models.Model):
    full_name = models.CharField(max_length=100)
    user = models.OneToOneField(User, models.CASCADE, related_name='profile')


class Item(models.Model):
    name = models.CharField(max_length=100)
    user = models.ForeignKey(User, models.CASCADE, related_name='items')


class House(models.Model):
    name = models.CharField(max_length=50)
    address = models.CharField(max_length=255)


class Room(models.Model):
    name = models.CharField(max_length=50)
    house = models.ForeignKey(House, models.CASCADE, related_name='rooms')
