from django.db import models


class ProductMetaDataType(models.Model):
    label = models.CharField(max_length=255)
    filterable = models.BooleanField(default=False)


class ProductMetaData(models.Model):
    value = models.TextField()
    metadata_type = models.ForeignKey(ProductMetaDataType, models.CASCADE)
