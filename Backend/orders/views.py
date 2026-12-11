from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from devices.models import Device
from .models import Order
from .serializers import OrderSerializer


class OrderListCreateAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        orders = (
            Order.objects.filter(customer=request.user)
            .select_related('device')
            .order_by('-order_id')
        )
        serializer = OrderSerializer(orders, many=True)
        return Response(serializer.data)

    def post(self, request):
        data = request.data.copy()
        device_ref = data.get('device')
        if device_ref is None:
            return Response(
                {"detail": "Device is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if str(device_ref).isdigit():
            device = get_object_or_404(Device, pk=int(device_ref))
        else:
            device = get_object_or_404(Device, slug=str(device_ref))

        data['device'] = device.device_id
        order_type = (data.get('order_type') or 'RENTAL').upper()
        data['order_type'] = order_type

        if not data.get('agreed_price'):
            default_price = device.rental_price if order_type == 'RENTAL' else device.sale_price
            if default_price is None:
                return Response(
                    {"detail": f"No {order_type.lower()} price configured for this device."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            data['agreed_price'] = str(default_price)

        serializer = OrderSerializer(data=data)
        if serializer.is_valid():
            serializer.save(customer=request.user)
            return Response(serializer.data, status=status.HTTP_201_CREATED)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
