
from django.db import models
from django.conf import settings


class Category(models.Model):

    category_id = models.AutoField(primary_key=True)

    category_name = models.CharField(max_length=100, unique=True)

    def __str__(self):
        return self.category_name


class Device(models.Model):

    device_id = models.AutoField(primary_key=True)

    title = models.CharField(max_length=200)

    slug = models.SlugField(max_length=200, unique=True, blank=True, null=True)

    description = models.TextField()

    # Device condition
    CONDITION_CHOICES = [
        ('NEW', 'New'),
        ('LIKE_NEW', 'Like New'),
        ('VERY_GOOD', 'Very Good'),
        ('GOOD', 'Good'),
        ('FAIR', 'Fair'),
    ]

    device_condition = models.CharField(
        max_length=100,
        choices=CONDITION_CHOICES
    )

    condition_description = models.TextField(blank=True, default='')

    condition_display = models.CharField(max_length=100, blank=True, default='')

    # Listing type
    LISTING_CHOICES = [
        ('RENTAL', 'Rental'),
        ('SALE', 'Sale'),
        ('BOTH', 'Both'),
    ]

    listing_type = models.CharField(
        max_length=20,
        choices=LISTING_CHOICES
    )

    # Owner relationship
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='devices'
    )

    # Category relationship
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name='devices'
    )

    rental_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )

    monthly_rate = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )

    original_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )

    sale_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )

    security_deposit = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )

    age_months = models.PositiveIntegerField(default=6)

    image_url = models.CharField(max_length=500, blank=True, null=True)

    gallery = models.JSONField(default=list, blank=True)

    specs = models.JSONField(default=list, blank=True)

    spec_details = models.JSONField(default=dict, blank=True)

    owner_rating = models.CharField(max_length=50, blank=True, default='')

    owner_display = models.CharField(max_length=100, blank=True, default='')

    location = models.CharField(max_length=150, blank=True, default='')

    status = models.CharField(max_length=20, default='ACTIVE')

    def __str__(self):
        return self.title


class Bundle(models.Model):
    bundle_id = models.AutoField(primary_key=True)
    slug = models.SlugField(max_length=120, unique=True)
    title = models.CharField(max_length=180)
    intended_use = models.CharField(max_length=120)
    description = models.TextField(blank=True, default='')
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name='bundles',
    )
    primary_device = models.ForeignKey(
        Device,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='primary_bundles',
    )
    devices = models.ManyToManyField(Device, blank=True, related_name='bundles')
    accessories = models.JSONField(default=list, blank=True)
    discount_percent = models.PositiveIntegerField(default=15)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.title


class SiteConfiguration(models.Model):
    key = models.CharField(max_length=50, primary_key=True, default='default')
    config = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.key
