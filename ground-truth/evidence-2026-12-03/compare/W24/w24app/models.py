from django.db import models
class Pony(models.Model):
    name = models.CharField(max_length=10)
class Rider(models.Model):
    ponies = models.ManyToManyField(Pony)
