import django
from django.conf import settings
settings.configure(SECRET_KEY='k', INSTALLED_APPS=['django.contrib.contenttypes', 'django.contrib.auth'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django import forms
from django.contrib.auth.forms import ReadOnlyPasswordHashField, UserChangeForm


class F(forms.Form):
    password = ReadOnlyPasswordHashField(disabled=False)


f = F(data={'password': 'tampered'}, initial={'password': 'pbkdf2_sha256$x'})
f.is_valid()
print('disabled=False: has_changed=%s bound value=%r cleaned=%r' % (f.has_changed(), f['password'].value(), f.cleaned_data['password']))


class G(forms.Form):
    password = ReadOnlyPasswordHashField()


g = G(data={'password': 'tampered'}, initial={'password': 'pbkdf2_sha256$x'})
g.is_valid()
print('default: has_changed=%s bound value=%r cleaned=%r' % (g.has_changed(), g['password'].value(), g.cleaned_data['password']))
print('UserChangeForm has clean_password:', hasattr(UserChangeForm, 'clean_password'))
