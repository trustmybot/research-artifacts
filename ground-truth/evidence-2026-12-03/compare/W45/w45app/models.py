from django.db import models


class ActiveManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().filter(active=True)


class Target(models.Model):
    name = models.CharField(max_length=10)
    active = models.BooleanField(default=True)

    objects = ActiveManager()
    all_objects = models.Manager()

    def __str__(self):
        return self.name


class Tag(models.Model):
    target = models.ForeignKey(Target, models.CASCADE, related_name='tags')
    label = models.CharField(max_length=10)


class Holder(models.Model):
    target = models.ForeignKey(Target, models.CASCADE, limit_choices_to=models.Q(tags__label__startswith='t'))
    plain = models.ForeignKey(Target, models.CASCADE, related_name='+', limit_choices_to={})
