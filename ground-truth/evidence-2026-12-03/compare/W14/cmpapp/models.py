from django.db import models


class A(models.Model):
    pass


class B(models.Model):
    a = models.ForeignKey(A, models.CASCADE)


class C(models.Model):
    a = models.ForeignKey(A, models.CASCADE)
    b = models.ForeignKey(B, models.CASCADE)


class User(models.Model):
    pass


class Entry(models.Model):
    created_by = models.ForeignKey(User, models.CASCADE, related_name='+')
    updated_by = models.ForeignKey(User, models.CASCADE, related_name='+')
