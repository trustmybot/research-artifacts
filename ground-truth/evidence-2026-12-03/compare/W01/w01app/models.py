from django.db import models
class Other(models.Model):
    name = models.CharField(max_length=16)
class CustomModel(models.Model):
    name = models.CharField(max_length=16)
    other = models.ForeignKey(Other, models.CASCADE, null=True)
class ProxyCustomModel(CustomModel):
    class Meta:
        proxy = True
class AnotherModel(models.Model):
    custom = models.ForeignKey(ProxyCustomModel, models.SET_NULL, null=True)
