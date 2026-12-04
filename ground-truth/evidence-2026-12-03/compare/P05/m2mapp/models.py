from django.db import models
class TestTagManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().select_related("master").exclude(name__startswith="hidden")
    def get_by_natural_key(self, name):
        return self.get(name=name)
class TestTagMaster(models.Model):
    name = models.CharField(max_length=120)
class TestTag(models.Model):
    objects = TestTagManager()
    name = models.CharField(max_length=120)
    master = models.ForeignKey(TestTagMaster, on_delete=models.SET_NULL, null=True)
    def natural_key(self):
        return (self.name,)
class Test(models.Model):
    name = models.CharField(max_length=120)
    tags = models.ManyToManyField(TestTag, blank=True)
