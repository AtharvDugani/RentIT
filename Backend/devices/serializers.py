from rest_framework import serializers
from .models import Category, Device


class CategorySerializer(serializers.ModelSerializer):

    class Meta:
        model = Category
        fields = '__all__'


class DeviceSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.category_name', read_only=True)
    category_slug = serializers.SerializerMethodField()
    owner_name = serializers.SerializerMethodField()
    owner_location = serializers.SerializerMethodField()
    condition_label = serializers.SerializerMethodField()

    class Meta:
        model = Device
        fields = '__all__'
        read_only_fields = ['owner']

    def get_category_slug(self, obj):
        return obj.category.category_name.strip().lower().replace(' ', '-')

    def get_owner_name(self, obj):
        return obj.owner_display or obj.owner.name

    def get_owner_location(self, obj):
        return obj.location or obj.owner.address or ''

    def get_condition_label(self, obj):
        return obj.condition_display or f"{obj.get_device_condition_display()} condition"
