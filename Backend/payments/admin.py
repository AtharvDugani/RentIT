from django.contrib import admin
from .models import CheckoutSession, Payment, WalletTransaction

admin.site.register(Payment)
admin.site.register(WalletTransaction)
admin.site.register(CheckoutSession)
