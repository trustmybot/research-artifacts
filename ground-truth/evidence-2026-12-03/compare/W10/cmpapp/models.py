from django.db import models


class Base(models.Model):
    a = models.CharField(max_length=10)

    class Meta:
        abstract = True


class Child(Base):
    b = models.CharField(max_length=10)


class Plain(models.Model):
    a = models.CharField(max_length=10)
    b = models.CharField(max_length=10)
