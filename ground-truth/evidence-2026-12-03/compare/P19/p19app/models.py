from django.db import models


class Account(models.Model):
    slug = models.SlugField()
