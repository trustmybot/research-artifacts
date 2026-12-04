import django
from django.conf import settings
settings.configure(TEMPLATES=[{'BACKEND': 'django.template.backends.django.DjangoTemplates'}])
django.setup()
from django.db import models
from django.template import Context, Template
class YearInSchool(models.TextChoices):
    FRESHMAN = 'FR', 'Freshman'
    SOPHOMORE = 'SO', 'Sophomore'
class Suit(models.IntegerChoices):
    DIAMOND = 1
class Plain(models.Choices):
    A = 'a'
Fn = models.IntegerChoices('Fn', 'X Y')
t = Template('{% if y == YearInSchool.FRESHMAN %}eq{% else %}ne{% endif %}|{{ YearInSchool.FRESHMAN.label }}|{{ Suit.DIAMOND }}|{{ Plain.A.value }}|{{ Fn.X.label }}|{{ YearInSchool }}')
print(t.render(Context({'y': YearInSchool.FRESHMAN, 'YearInSchool': YearInSchool, 'Suit': Suit, 'Plain': Plain, 'Fn': Fn})))
print([getattr(c, 'do_not_call_in_templates', None) for c in (YearInSchool, Suit, Plain, Fn)])
print('member attr', YearInSchool.FRESHMAN.do_not_call_in_templates, 'in members', 'do_not_call_in_templates' in YearInSchool.__members__)
