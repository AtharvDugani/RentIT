
from django.db import models
from django.conf import settings
from orders.models import Order


class Payment(models.Model):

    payment_id = models.AutoField(primary_key=True)

    order = models.ForeignKey(
        Order,
        on_delete=models.PROTECT,
        related_name='payments'
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='payments'
    )

    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    payment_type = models.CharField(
        max_length=30
    )

    commission = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0.00
    )

    paid_at = models.DateTimeField(
        null=True,
        blank=True
    )

    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('SUCCESS', 'Success'),
        ('FAILED', 'Failed'),
        ('REFUNDED', 'Refunded'),
    ]

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='PENDING'
    )

    def __str__(self):
        return f"Payment {self.payment_id}"
