from django.contrib import admin
from django.contrib.auth.models import User
from django.urls import include, path

from .admin import ReadOnlyRelatedFieldAdmin
from .models import Language, ReadOnlyRelatedField

default_site = admin.AdminSite(name='admin')
default_site.register(ReadOnlyRelatedField, ReadOnlyRelatedFieldAdmin)
default_site.register(Language)
default_site.register(User)

custom_site = admin.AdminSite(name='custom')
custom_site.register(ReadOnlyRelatedField, ReadOnlyRelatedFieldAdmin)
custom_site.register(User)

renamed_site = admin.AdminSite(name='other_site')
renamed_site.register(ReadOnlyRelatedField, ReadOnlyRelatedFieldAdmin)
renamed_site.register(Language)
renamed_site.register(User)

ghost_site = admin.AdminSite(name='ghost')
ghost_site.register(ReadOnlyRelatedField, ReadOnlyRelatedFieldAdmin)
ghost_site.register(Language)
ghost_model_admin = ghost_site._registry[ReadOnlyRelatedField]

urlpatterns = [
    path('default/', default_site.urls),
    path('custom/', custom_site.urls),
    path('renamed/', include((renamed_site.get_urls(), 'admin'), namespace='renamed')),
    path('ghost/<path:object_id>/change/', ghost_site.admin_view(ghost_model_admin.change_view)),
]
