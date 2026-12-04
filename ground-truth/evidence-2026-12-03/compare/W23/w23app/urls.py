from django.contrib import admin
from django.urls import include, path

from .models import Author, Book


class BookAdmin(admin.ModelAdmin):
    readonly_fields = ['author']


full_site = admin.AdminSite(name='custom_full')
full_site.register(Author)
full_site.register(Book, BookAdmin)

partial_site = admin.AdminSite(name='custom_partial')
partial_site.register(Book, BookAdmin)

admin.site.register(Author)
admin.site.register(Book, BookAdmin)

urlpatterns = [
    path('admin/', admin.site.urls),
    path('custom-full/', full_site.urls),
    path('custom-partial/', partial_site.urls),
    path('other/', include(([path('', lambda r: None, name='index')], 'custom_full'), namespace='otherapp')),
]
