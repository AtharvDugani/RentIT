
from django.db import models
from django.conf import settings
from django.utils import timezone
from devices.models import Device


class Order(models.Model):

    order_id = models.AutoField(primary_key=True)

    device = models.ForeignKey(
        Device,
        on_delete=models.PROTECT,
        related_name='orders'
    )

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='orders'
    )

    ORDER_TYPE_CHOICES = [
        ('RENTAL', 'Rental'),
        ('SALE', 'Sale'),
    ]

    order_type = models.CharField(
        max_length=10,
        choices=ORDER_TYPE_CHOICES
    )

    agreed_price = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    STATUS_CHOICES = [
        ('PENDING', 'Pending Approval'),
        ('APPROVED', 'Approved'),
        ('REJECTED', 'Rejected'),
        ('CONFIRMED', 'Confirmed'),
        ('DISPATCHED', 'Out for Delivery'),
        ('ACTIVE', 'Active Rental'),
        ('RETURN_REQUESTED', 'Return Requested'),
        ('COMPLETED', 'Completed'),
        ('CANCELLED', 'Cancelled'),
    ]

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='PENDING'
    )

    start_date = models.DateField(
        null=True,
        blank=True
    )

    end_date = models.DateField(
        null=True,
        blank=True
    )

    requested_end_date = models.DateField(
        null=True,
        blank=True
    )

    confirmed_delivery_date = models.DateField(
        null=True,
        blank=True
    )

    rental_days = models.PositiveIntegerField(
        null=True,
        blank=True
    )

    rental_charge = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    security_deposit = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    deposit_refunded = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    deposit_deducted = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    delivery_fee = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    promo_discount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    wallet_used = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    promo_code = models.CharField(max_length=40, blank=True, default='')

    handoff_method = models.CharField(max_length=20, default='COURIER')

    proposed_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )

    negotiation_note = models.CharField(max_length=255, blank=True, default='')

    return_reason = models.TextField(blank=True, default='')

    created_at = models.DateTimeField(default=timezone.now)

    def __str__(self):
        return f"Order {self.order_id}"
