from django.db import models
from django.db.models import Q


class ActiveManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().filter(active=True)


class Char(models.Model):
    name = models.CharField(max_length=50)
    active = models.BooleanField(default=True)

    active_objects = ActiveManager()
    objects = models.Manager()

    class Meta:
        default_manager_name = 'active_objects'
        base_manager_name = 'objects'

    def __str__(self):
        return self.name


class Joke(models.Model):
    funny = models.BooleanField(default=False)
    fooled = models.ForeignKey(Char, models.CASCADE, related_name='jokes')
    fooled_today = models.ManyToManyField(Char, related_name='jokes_today')


class Pick(models.Model):
    by_q = models.ForeignKey(Char, models.CASCADE, related_name='+', limit_choices_to=Q(jokes__funny=True))
    by_dict = models.ForeignKey(Char, models.CASCADE, related_name='+', limit_choices_to={'name__startswith': 'a'})
    by_empty = models.ForeignKey(Char, models.CASCADE, related_name='+', limit_choices_to={})
    many = models.ManyToManyField(Char, related_name='+', limit_choices_to=Q(jokes__funny=True, jokes_today__funny=True))
