import re

from django.contrib.auth.models import User
from django.test import TestCase, override_settings

from .models import Book, Chapter, Language, ReadOnlyRelatedField


@override_settings(ROOT_URLCONF='admin_views.b11_probe_urls')
class B11ReadonlyFkLinkProbe(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.superuser = User.objects.create_superuser(username='super', password='secret', email='s@example.com')
        chapter = Chapter.objects.create(title='Chapter 1', content='c', book=Book.objects.create(name='Book 1'))
        language = Language.objects.create(iso='_40', name='Test')
        cls.obj = ReadOnlyRelatedField.objects.create(chapter=chapter, language=language, user=cls.superuser)

    def setUp(self):
        self.client.force_login(self.superuser)

    def show(self, label, url):
        response = self.client.get(url)
        divs = re.findall(r'<div class="readonly">(.*?)</div>', response.content.decode(), re.S)
        print('PROBE %s | GET %s -> %s | readonly divs: %s' % (label, url, response.status_code, divs))

    def test_probe(self):
        pk = self.obj.pk
        self.show('default site', '/default/admin_views/readonlyrelatedfield/%s/change/' % pk)
        self.show('custom site, Language registered only on default site (reviewer case)',
                  '/custom/admin_views/readonlyrelatedfield/%s/change/' % pk)
        self.show('site name other_site included under instance namespace renamed',
                  '/renamed/admin_views/readonlyrelatedfield/%s/change/' % pk)
        self.show('site ghost with no URL namespace, change_view mounted directly', '/ghost/%s/change/' % pk)
