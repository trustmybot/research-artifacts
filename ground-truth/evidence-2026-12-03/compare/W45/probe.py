import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['w45app'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django import forms
from django.db import connection
from w45app.models import Holder, Tag, Target

with connection.schema_editor() as ed:
    for m in (Target, Tag, Holder):
        ed.create_model(m)
a = Target.all_objects.create(name='a')
h = Target.all_objects.create(name='hidden', active=False)
for t in (a, h):
    Tag.objects.create(target=t, label='t1')
    Tag.objects.create(target=t, label='t2')


class HolderForm(forms.ModelForm):
    class Meta:
        model = Holder
        fields = ['target', 'plain']


class AllTargetsForm(forms.ModelForm):
    target = forms.ModelChoiceField(queryset=Target.all_objects.all(), limit_choices_to={'tags__label': 't1'})

    class Meta:
        model = Holder
        fields = ['target']


class NoQuerysetForm(forms.ModelForm):
    target = forms.ModelChoiceField(queryset=None, limit_choices_to={'tags__label': 't1'})

    class Meta:
        model = Holder
        fields = ['target']


f = HolderForm()
print('1 issue: choices for Q with join ->', [str(o) for o in f.fields['target'].queryset])
print('2 empty dict limit_choices_to: WHERE of queryset ->', str(f.fields['plain'].queryset.query).partition('WHERE')[2] or None)
print('3 issue SQL WHERE ->', str(f.fields['target'].queryset.query).partition('WHERE')[2])
print('4 ModelChoiceField(queryset=Target.all_objects.all(), limit_choices_to) ->', [str(o) for o in AllTargetsForm().fields['target'].queryset])
try:
    print('5 ModelChoiceField(queryset=None, limit_choices_to) ->', NoQuerysetForm().fields['target'].queryset)
except AttributeError as e:
    print('5 ModelChoiceField(queryset=None, limit_choices_to) -> AttributeError', e)
