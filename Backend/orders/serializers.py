from rest_framework import serializers
from .models import Order


class OrderSerializer(serializers.ModelSerializer):
    device_title = serializers.CharField(source='device.title', read_only=True)
    device_slug = serializers.CharField(source='device.slug', read_only=True)
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_email = serializers.CharField(source='customer.email', read_only=True)
    owner_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    delivery_status = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'order_id',
            'device',
            'device_title',
            'device_slug',
            'customer',
            'customer_name',
            'customer_email',
            'owner_name',
            'order_type',
            'agreed_price',
            'rental_charge',
            'security_deposit',
            'deposit_refunded',
            'deposit_deducted',
            'delivery_fee',
            'promo_discount',
            'wallet_used',
            'promo_code',
            'handoff_method',
            'status',
            'status_display',
            'delivery_status',
            'start_date',
            'end_date',
            'requested_end_date',
            'confirmed_delivery_date',
            'rental_days',
            'proposed_price',
            'negotiation_note',
            'return_reason',
            'created_at',
        ]
        read_only_fields = [
            'order_id',
            'customer',
            'status',
            'device_title',
            'device_slug',
            'customer_name',
            'customer_email',
            'owner_name',
            'status_display',
            'delivery_status',
            'confirmed_delivery_date',
            'deposit_refunded',
            'deposit_deducted',
            'created_at',
        ]

    def get_owner_name(self, obj):
        return obj.device.owner_display or obj.device.owner.name

    def get_delivery_status(self, obj):
        latest = obj.deliveries.order_by('-delivery_id').first()
        return latest.status if latest else 'PENDING'
