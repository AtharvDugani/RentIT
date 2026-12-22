from django.contrib import admin
from .models import Notification, User, WishlistItem

admin.site.register(User)
admin.site.register(WishlistItem)
admin.site.register(Notification)
