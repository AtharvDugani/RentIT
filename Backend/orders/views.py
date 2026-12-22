from datetime import date, timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Notification
from delivery.models import Delivery
from devices.models import Device
from payments.models import Payment
from .models import Order
from .serializers import OrderSerializer

PROMO_RATES = {
    'RENT10': Decimal('0.10'),
    'WEEKEND15': Decimal('0.15'),
}

DELIVERY_FEE = Decimal('150.00')
DEPOSIT_PER_RENTAL = Decimal('1000.00')


def _resolve_device(ref):
    ref_str = str(ref).strip()
    dev = Device.objects.filter(slug=ref_str).first()
    if dev:
        return dev
    if ref_str.isdigit():
        return get_object_or_404(Device, pk=int(ref_str))
    return get_object_or_404(Device, slug=ref_str)


class OrderListCreateAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        # if not request.user or not request.user.is_authenticated:
        #     return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        orders = (
            Order.objects.filter(customer=request.user)
            .select_related('device')
            .order_by('-order_id')
        )
        serializer = OrderSerializer(orders, many=True)
        return Response(serializer.data)

    def post(self, request):
        # if not request.user or not request.user.is_authenticated:
        #     return Response({'message': 'Please sign in first.'}, status=status.HTTP_401_UNAUTHORIZED)
        data = request.data.copy()
        device_ref = data.get('device')
        if device_ref is None:
            return Response(
                {'detail': 'Device is required.', 'message': 'Device is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        device = _resolve_device(device_ref)
        data['device'] = device.device_id
        order_type = (data.get('order_type') or 'RENTAL').upper()
        data['order_type'] = order_type

        if not data.get('agreed_price'):
            default_price = device.rental_price if order_type == 'RENTAL' else device.sale_price
            if default_price is None:
                return Response(
                    {'detail': f'No {order_type.lower()} price configured for this device.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            data['agreed_price'] = str(default_price)

        serializer = OrderSerializer(data=data)
        if serializer.is_valid():
            order = serializer.save(customer=request.user)
            status_label = 'Requested' if order_type == 'RENTAL' else 'Order placed'
            price_val = int(round(float(order.agreed_price)))
            price_text = f"₹{price_val:,} / day" if order_type == 'RENTAL' else f"₹{price_val:,}"
            Notification.objects.create(
                user=request.user,
                device=device,
                title=f"{device.title}: {status_label}",
                price_text=price_text,
                status='New',
            )
            return Response(serializer.data, status=status.HTTP_201_CREATED)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class CartCheckoutAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        # if not request.user or not request.user.is_authenticated:
        #     return Response({'message': 'Please sign in before confirming your booking.'}, status=status.HTTP_401_UNAUTHORIZED)
        raw_items = request.data.get('items')
        if not isinstance(raw_items, list) or len(raw_items) == 0:
            return Response(
                {'message': 'Your cart is empty.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        handoff = (request.data.get('handoff') or 'pickup').strip().lower()
        promo_code = (request.data.get('promoCode') or '').strip().upper()
        use_wallet = bool(request.data.get('useWallet'))
        start_date_str = (request.data.get('startDate') or '').strip()

        start_dt = date.today()
        if start_date_str:
            try:
                start_dt = date.fromisoformat(start_date_str)
            except ValueError:
                return Response(
                    {'message': 'Invalid rental start date.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        prepared = []
        subtotal = Decimal('0.00')
        deposit_total = Decimal('0.00')

        for raw in raw_items:
            ref = raw.get('id') or raw.get('device')
            if not ref:
                continue
            device = _resolve_device(ref)
            mode = (raw.get('mode') or 'rent').strip().lower()
            if mode not in ('rent', 'buy'):
                mode = 'rent'
            try:
                days = max(1, min(30, int(raw.get('days', 3))))
            except (TypeError, ValueError):
                days = 3

            if mode == 'buy':
                line_total = device.sale_price or Decimal('0.00')
                end_dt = None
                order_type = 'SALE'
            else:
                daily = device.rental_price or Decimal('0.00')
                line_total = daily * days
                end_dt = start_dt + timedelta(days=days)
                order_type = 'RENTAL'
                deposit_total += DEPOSIT_PER_RENTAL

            subtotal += line_total
            prepared.append({
                'device': device,
                'order_type': order_type,
                'days': days,
                'line_total': line_total,
                'start_date': start_dt if order_type == 'RENTAL' else None,
                'end_date': end_dt,
            })

        if not prepared:
            return Response(
                {'message': 'No valid items found in cart.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        delivery_fee = DELIVERY_FEE if handoff == 'delivery' else Decimal('0.00')
        discount_rate = PROMO_RATES.get(promo_code, Decimal('0.00'))
        promo_discount = (subtotal * discount_rate).quantize(Decimal('0.01'))

        with transaction.atomic():
            UserModel = get_user_model()
            user = UserModel.objects.select_for_update().get(pk=request.user.pk)
            before_wallet = max(Decimal('0.00'), subtotal + delivery_fee - promo_discount)
            wallet_used = Decimal('0.00')
            if use_wallet and user.wallet_balance > 0:
                wallet_used = min(user.wallet_balance, before_wallet)
                user.wallet_balance = (user.wallet_balance - wallet_used).quantize(Decimal('0.01'))
                user.save(update_fields=['wallet_balance'])

            total_payable = max(Decimal('0.00'), before_wallet - wallet_used + deposit_total)
            created_orders = []

            for item in prepared:
                order = Order.objects.create(
                    device=item['device'],
                    customer=user,
                    order_type=item['order_type'],
                    agreed_price=item['line_total'],
                    status='CONFIRMED',
                    start_date=item['start_date'],
                    end_date=item['end_date'],
                )
                Payment.objects.create(
                    order=order,
                    user=user,
                    amount=item['line_total'],
                    payment_type='RENTAL_CHECKOUT' if item['order_type'] == 'RENTAL' else 'PURCHASE_CHECKOUT',
                    paid_at=timezone.now(),
                    status='SUCCESS',
                )
                Delivery.objects.create(
                    order=order,
                    method='COURIER' if handoff == 'delivery' else 'PICKUP',
                    direction='TO_CUSTOMER',
                    status='PENDING',
                )
                status_text = f"Booked ({item['days']}d)" if item['order_type'] == 'RENTAL' else 'Order confirmed'
                Notification.objects.create(
                    user=user,
                    device=item['device'],
                    title=f"{item['device'].title}: {status_text}",
                    price_text=f"₹{int(round(float(item['line_total']))):,}",
                    status='Confirmed',
                )
                created_orders.append(order.order_id)

        return Response(
            {
                'message': f"Booking confirmed! Order #{', #'.join(str(x) for x in created_orders)}.",
                'order_ids': created_orders,
                'subtotal': float(subtotal),
                'delivery_fee': float(delivery_fee),
                'promo_discount': float(promo_discount),
                'wallet_used': float(wallet_used),
                'deposit': float(deposit_total),
                'total_payable': float(total_payable),
                'wallet_balance': float(user.wallet_balance),
            },
            status=status.HTTP_201_CREATED,
        )
