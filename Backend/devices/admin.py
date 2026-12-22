from django.contrib import admin
from .models import Bundle, Category, Device, SiteConfiguration

admin.site.register(Device)
admin.site.register(Category)
admin.site.register(Bundle)
admin.site.register(SiteConfiguration)
