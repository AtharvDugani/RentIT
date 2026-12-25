
from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager
from decimal import Decimal


class CustomUserManager(BaseUserManager):

    use_in_migrations = True

    def create_user(self, email, password=None, **extra_fields):

        if not email:
            raise ValueError("Email address is required")

        email = self.normalize_email(email)

        full_name = (extra_fields.get('name') or '').strip()
        first_name = (extra_fields.get('first_name') or '').strip()
        last_name = (extra_fields.get('last_name') or '').strip()

        if full_name and not (first_name or last_name):
            parts = full_name.split(None, 1)
            extra_fields['first_name'] = parts[0]
            extra_fields['last_name'] = parts[1] if len(parts) > 1 else ''
        elif (first_name or last_name) and not full_name:
            extra_fields['name'] = f"{first_name} {last_name}".strip()

        user = self.model(email=email, **extra_fields)

        user.set_password(password)

        user.save(using=self._db)

        return user

    def create_superuser(self, email, password=None, **extra_fields):

        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_active', True)
        extra_fields.setdefault('role', 'SUPERADMIN')

        if extra_fields.get('is_staff') is not True:
            raise ValueError("Superuser must have is_staff=True")

        if extra_fields.get('is_superuser') is not True:
            raise ValueError("Superuser must have is_superuser=True")

        return self.create_user(email, password, **extra_fields)


class User(AbstractUser):

    username = None

    objects = CustomUserManager()

    user_id = models.AutoField(primary_key=True)

    name = models.CharField(max_length=100)

    email = models.EmailField(unique=True)

    phone = models.CharField(max_length=15)

    address = models.TextField(blank=True, null=True)

    ROLE_CHOICES = [
        ('CUSTOMER', 'Customer'),
        ('ADMIN', 'Admin'),
        ('SUPERADMIN', 'Superadmin'),
    ]

    role = models.CharField(
        max_length=15,
        choices=ROLE_CHOICES,
        default='CUSTOMER'
    )

    KYC_CHOICES = [
        ('PENDING', 'Pending'),
        ('VERIFIED', 'Verified'),
        ('REJECTED', 'Rejected'),
    ]

    kyc_status = models.CharField(
        max_length=10,
        choices=KYC_CHOICES,
        default='PENDING'
    )

    wallet_balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00')
    )

    USERNAME_FIELD = 'email'

    REQUIRED_FIELDS = ['name', 'phone']

    def __str__(self):
        return self.email


class WishlistItem(models.Model):
    wishlist_id = models.AutoField(primary_key=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='wishlist_items')
    device = models.ForeignKey('devices.Device', on_delete=models.CASCADE, related_name='wishlisted_by')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'device')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.email} - {self.device.title}"


class Notification(models.Model):
    notification_id = models.AutoField(primary_key=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    device = models.ForeignKey(
        'devices.Device',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='notifications',
    )
    conversation_id = models.IntegerField(null=True, blank=True)
    message_id = models.IntegerField(null=True, blank=True)
    notification_type = models.CharField(max_length=30, default='GENERAL')
    title = models.CharField(max_length=255)
    price_text = models.CharField(max_length=80, blank=True, default='')
    status = models.CharField(max_length=40, default='New')
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.email}: {self.title}"


class Conversation(models.Model):
    conversation_id = models.AutoField(primary_key=True)
    renter = models.ForeignKey(User, on_delete=models.CASCADE, related_name='renter_conversations')
    lister = models.ForeignKey(User, on_delete=models.CASCADE, related_name='lister_conversations')
    device = models.ForeignKey(
        'devices.Device',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='conversations',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('renter', 'lister', 'device')
        ordering = ['-updated_at', '-conversation_id']

    def __str__(self):
        dev = self.device.title if self.device else 'General'
        return f"Conv #{self.conversation_id} ({self.renter.email} <-> {self.lister.email} · {dev})"


class ChatMessage(models.Model):
    message_id = models.AutoField(primary_key=True)
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='messages',
    )
    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name='sent_messages')
    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name='received_messages')
    device = models.ForeignKey(
        'devices.Device',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='chat_messages',
    )
    message_type = models.CharField(max_length=24, default='TEXT')
    body = models.TextField()
    original_daily_rate = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    proposed_daily_rate = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    rental_days = models.PositiveIntegerField(null=True, blank=True)
    offer_status = models.CharField(max_length=20, default='NONE')
    responded_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='responded_offers',
    )
    responded_at = models.DateTimeField(null=True, blank=True)
    parent_offer = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='followups',
    )
    accepted_order_id = models.IntegerField(null=True, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'message_id']

    def __str__(self):
        return f"Msg #{self.message_id} {self.sender.email} -> {self.recipient.email}"
