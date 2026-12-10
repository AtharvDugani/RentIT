
from django.db import models
from django.conf import settings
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
        ('PENDING', 'Pending'),
        ('CONFIRMED', 'Confirmed'),
        ('ACTIVE', 'Active'),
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

    def __str__(self):
        return f"Order {self.order_id}"
