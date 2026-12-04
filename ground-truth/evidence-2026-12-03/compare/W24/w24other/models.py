from django.db import models
class Barn(models.Model):
    name = models.CharField(max_length=10)
