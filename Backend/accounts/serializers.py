from rest_framework import serializers
from .models import User


class UserRegistrationSerializer(serializers.ModelSerializer):
    name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=15, required=False, allow_blank=True, default='')
    address = serializers.CharField(required=False, allow_blank=True, allow_null=True, default='')
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = [
            'user_id',
            'name',
            'first_name',
            'last_name',
            'email',
            'phone',
            'address',
            'password',
        ]
        read_only_fields = ['user_id']

    def validate(self, attrs):
        first_name = (attrs.get('first_name') or '').strip()
        last_name = (attrs.get('last_name') or '').strip()
        full_name = (attrs.get('name') or '').strip()

        if not first_name and not full_name:
            raise serializers.ValidationError({'first_name': 'First name or full name is required.'})

        if full_name and not (first_name or last_name):
            parts = full_name.split(None, 1)
            first_name = parts[0]
            last_name = parts[1] if len(parts) > 1 else ''
        elif not full_name:
            full_name = f"{first_name} {last_name}".strip()

        attrs['first_name'] = first_name
        attrs['last_name'] = last_name
        attrs['name'] = full_name
        attrs['phone'] = (attrs.get('phone') or '').strip()
        attrs['address'] = (attrs.get('address') or '').strip()
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(
            email=validated_data['email'],
            password=validated_data['password'],
            name=validated_data['name'],
            first_name=validated_data['first_name'],
            last_name=validated_data['last_name'],
            phone=validated_data.get('phone', ''),
            address=validated_data.get('address', ''),
        )
