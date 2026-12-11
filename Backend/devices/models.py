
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

    description = models.TextField()

    # Device condition
    CONDITION_CHOICES = [
        ('NEW', 'New'),
        ('LIKE_NEW', 'Like New'),
        ('GOOD', 'Good'),
        ('FAIR', 'Fair'),
    ]

    device_condition = models.CharField(
        max_length=100,
        choices=CONDITION_CHOICES
    )

    condition_description = models.TextField()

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

    image_url = models.URLField(max_length=500, blank=True, null=True)

    status = models.CharField(max_length=20, default='ACTIVE')

    def __str__(self):
        return self.title
