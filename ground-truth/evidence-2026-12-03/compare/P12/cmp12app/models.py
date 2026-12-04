from django.contrib.auth.models import User
from django.db import models


class A(models.Model):
    pass


class B(models.Model):
    a = models.ForeignKey(A, on_delete=models.CASCADE)


class C(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE)


class Code(models.Model):
    code = models.CharField(primary_key=True, max_length=10)

    def __str__(self):
        return 'Code object %s' % self.code


class Tag(models.Model):
    code = models.ForeignKey(Code, on_delete=models.CASCADE)
    a = models.ForeignKey(A, on_delete=models.CASCADE)


class Measure(models.Model):
    count = models.IntegerField()
    ratio = models.FloatField()
