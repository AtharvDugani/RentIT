
from django.db import models
from orders.models import Order


class Delivery(models.Model):

    delivery_id = models.AutoField(primary_key=True)

    order = models.ForeignKey(
        Order,
        on_delete=models.PROTECT,
        related_name='deliveries'
    )

    METHOD_CHOICES = [
        ('PICKUP', 'Self Pickup'),
        ('COURIER', 'Courier'),
    ]

    method = models.CharField(
        max_length=20,
        choices=METHOD_CHOICES
    )

    DIRECTION_CHOICES = [
        ('TO_CUSTOMER', 'To Customer'),
        ('TO_OWNER', 'To Owner'),
    ]

    direction = models.CharField(
        max_length=20,
        choices=DIRECTION_CHOICES
    )

    tracking_number = models.CharField(
        max_length=100,
        blank=True,
        null=True
    )

    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('IN_TRANSIT', 'In Transit'),
        ('DELIVERED', 'Delivered'),
        ('FAILED', 'Failed'),
    ]

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='PENDING'
    )

    condition_notes = models.TextField(
        blank=True,
        null=True
    )

    estimated_delivery_date = models.DateField(
        blank=True,
        null=True
    )

    delivered_at = models.DateTimeField(
        blank=True,
        null=True
    )

    def __str__(self):
        return f"Delivery {self.delivery_id}"
