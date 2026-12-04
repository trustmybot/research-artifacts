import uuid

from django.db import models


class Tagged(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4)
    name = models.CharField(max_length=10)


class Blog(models.Model):
    name = models.CharField(max_length=10)
