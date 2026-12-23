from django.contrib import admin
from .models import ChatMessage, Notification, User, WishlistItem

admin.site.register(User)
admin.site.register(WishlistItem)
admin.site.register(Notification)
admin.site.register(ChatMessage)
