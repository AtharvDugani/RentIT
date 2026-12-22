
from django.db import models
from django.conf import settings
from orders.models import Order


class Payment(models.Model):

    payment_id = models.AutoField(primary_key=True)

    order = models.ForeignKey(
        Order,
        on_delete=models.PROTECT,
        related_name='payments',
        null=True,
        blank=True,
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


class WalletTransaction(models.Model):
    TX_TYPE_CHOICES = [
        ('TOPUP', 'Wallet Top-up'),
        ('RENTAL_PAYMENT', 'Rental Payment'),
        ('PURCHASE_PAYMENT', 'Purchase Payment'),
        ('DEPOSIT_HOLD', 'Security Deposit Hold'),
        ('DEPOSIT_REFUND', 'Security Deposit Refund'),
        ('DEPOSIT_DEDUCTION', 'Deposit Deduction'),
        ('REVERSAL', 'Reversal'),
    ]

    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('SUCCESS', 'Success'),
        ('FAILED', 'Failed'),
    ]

    tx_id = models.AutoField(primary_key=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='wallet_transactions',
    )
    order = models.ForeignKey(
        Order,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='wallet_transactions',
    )
    tx_type = models.CharField(max_length=30, choices=TX_TYPE_CHOICES)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    balance_after = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    payment_method = models.CharField(max_length=40, default='WALLET')
    gateway_order_id = models.CharField(max_length=120, unique=True)
    gateway_payment_id = models.CharField(max_length=120, blank=True, default='')
    gateway_signature = models.CharField(max_length=255, blank=True, default='')
    description = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at', '-tx_id']

    def __str__(self):
        return f"WalletTx #{self.tx_id} ({self.tx_type} ₹{self.amount} - {self.status})"


class CheckoutSession(models.Model):
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('SUCCESS', 'Success'),
        ('FAILED', 'Failed'),
    ]

    session_id = models.AutoField(primary_key=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='checkout_sessions',
    )
    gateway_order_id = models.CharField(max_length=120, unique=True)
    gateway_payment_id = models.CharField(max_length=120, blank=True, default='')
    gateway_signature = models.CharField(max_length=255, blank=True, default='')
    payment_method = models.CharField(max_length=40, default='UPI')
    payment_label = models.CharField(max_length=120, blank=True, default='')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    handoff = models.CharField(max_length=20, default='delivery')
    promo_code = models.CharField(max_length=40, blank=True, default='')
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    promo_discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    deposit_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    wallet_used = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    payable_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    items_snapshot = models.JSONField(default=list)
    created_order_ids = models.JSONField(default=list, blank=True)
    failure_reason = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at', '-session_id']

    def __str__(self):
        return f"CheckoutSession {self.gateway_order_id} ({self.status})"
