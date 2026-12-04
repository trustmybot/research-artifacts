from django.db import models
class Parent(models.Model):
    code = models.CharField(max_length=10, unique=True)
class Child(models.Model):
    parent = models.ForeignKey(Parent, models.CASCADE, to_field="code")
