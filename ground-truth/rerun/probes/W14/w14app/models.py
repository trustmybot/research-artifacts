from django.db import models


class Owner(models.Model):
    pass


class A(models.Model):
    owner = models.ForeignKey(Owner, models.CASCADE)


class B(models.Model):
    owner = models.ForeignKey(Owner, models.CASCADE)


class Entry(models.Model):
    a = models.ForeignKey(A, models.CASCADE, null=True)
    b = models.ForeignKey(B, models.CASCADE, null=True)
