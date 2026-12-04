from django.db import models
from django.db.models import Q, CheckConstraint, UniqueConstraint
class CodedCheck(CheckConstraint):
    violation_error_code = "class_level_code"
class Thing(models.Model):
    n = models.IntegerField()
    m = models.IntegerField(default=0)
    class Meta:
        constraints = [
            CodedCheck(check=Q(n__gte=0), name="n_gte_0"),
            UniqueConstraint(fields=["m"], name="uniq_m", violation_error_code="uniq_code"),
        ]
