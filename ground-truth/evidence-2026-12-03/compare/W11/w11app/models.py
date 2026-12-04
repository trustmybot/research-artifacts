import uuid
from django.db import models
class Thing(models.Model):
    pkid = models.BigAutoField(primary_key=True, editable=False)
    id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=191)
class SubThing(models.Model):
    name = models.CharField(max_length=191)
    thing = models.ForeignKey(Thing, to_field="id", on_delete=models.CASCADE, related_name="subthings")
class AutoParent(models.Model):
    name = models.CharField(max_length=10)
class AutoChild(models.Model):
    name = models.CharField(max_length=10)
    parent = models.ForeignKey(AutoParent, models.CASCADE)
