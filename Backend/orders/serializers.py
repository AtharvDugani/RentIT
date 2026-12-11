from rest_framework import serializers
from .models import Order


class OrderSerializer(serializers.ModelSerializer):
    device_title = serializers.CharField(source='device.title', read_only=True)

    class Meta:
        model = Order
        fields = [
            'order_id',
            'device',
            'device_title',
            'customer',
            'order_type',
            'agreed_price',
            'status',
            'start_date',
            'end_date',
        ]
        read_only_fields = ['order_id', 'customer', 'status', 'device_title']
