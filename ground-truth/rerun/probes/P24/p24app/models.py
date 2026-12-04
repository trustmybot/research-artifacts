from django.db import models


class House(models.Model):
    name = models.CharField(max_length=50)
    address = models.CharField(max_length=255)


class Room(models.Model):
    name = models.CharField(max_length=50)
    house = models.ForeignKey(House, models.CASCADE, related_name="rooms")
