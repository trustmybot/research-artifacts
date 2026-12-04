from django.db import models
class GrandBase(models.Model):
    gb_field = models.IntegerField(default=0)
class Base(GrandBase):
    base_id = models.IntegerField(default=0)
    field_base = models.IntegerField()
class OtherBase(models.Model):
    otherbase_id = models.AutoField(primary_key=True)
    field_otherbase = models.IntegerField()
class Child(Base, OtherBase):
    pass
