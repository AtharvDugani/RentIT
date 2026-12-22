from datetime import date, timedelta
from decimal import Decimal
import uuid

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Notification
from accounts.views import is_admin_user
from delivery.models import Delivery
from devices.models import Device
from devices.pricing import (
    DEFAULT_MAX_DAYS,
    DEFAULT_MIN_DAYS,
    calculate_rental_quote,
)
from payments.models import CheckoutSession, Payment, WalletTransaction
from payments.views import _sign_payment
from .models import Order
from .serializers import OrderSerializer

PROMO_RATES = {
    'RENT10': Decimal('0.10'),
    'WEEKEND15': Decimal('0.15'),
}

ESTIMATED_DISPATCH_LEAD_DAYS = 2
COMMITTED_DEVICE_STATUSES = ('APPROVED', 'CONFIRMED', 'DISPATCHED', 'ACTIVE', 'RETURN_REQUESTED')
USER_OPEN_ORDER_STATUSES = ('PENDING', 'APPROVED', 'CONFIRMED', 'DISPATCHED', 'ACTIVE', 'RETURN_REQUESTED')


def _check_device_bookable(device, user):
    if device.status != 'ACTIVE':
        return 'This device is no longer active.'
    if Order.objects.filter(device=device, customer=user, status__in=USER_OPEN_ORDER_STATUSES).exists():
        return f'You already have an active or pending booking for "{device.title}". Manage or cancel it in My rentals.'
    if Order.objects.filter(device=device, status__in=COMMITTED_DEVICE_STATUSES).exists():
        return f'"{device.title}" is currently booked by another renter or out for delivery.'
    if Order.objects.filter(device=device, order_type='SALE', status='COMPLETED').exists():
        return f'"{device.title}" has already been sold.'
    return None


def _resolve_device(ref):
    ref_str = str(ref).strip()
    dev = Device.objects.filter(slug=ref_str).exclude(status='DELETED').first()
    if dev:
        return dev
    if ref_str.isdigit():
        return get_object_or_404(Device.objects.exclude(status='DELETED'), pk=int(ref_str))
    return get_object_or_404(Device.objects.exclude(status='DELETED'), slug=ref_str)


def _estimated_delivery_date():
    return date.today() + timedelta(days=ESTIMATED_DISPATCH_LEAD_DAYS)


def _parse_rental_end_date(raw_end_date, raw_days=None, base_delivery_date=None):
    base_dt = base_delivery_date or _estimated_delivery_date()
    if raw_end_date:
        try:
            end_dt = date.fromisoformat(str(raw_end_date).strip())
        except ValueError:
            return None, None, 'Invalid return end date format (expected YYYY-MM-DD).'
        days = (end_dt - base_dt).days
    elif raw_days not in (None, ''):
        try:
            days = int(raw_days)
        except (TypeError, ValueError):
            return None, None, 'Invalid rental duration.'
        end_dt = base_dt + timedelta(days=days)
    else:
        days = DEFAULT_MIN_DAYS
        end_dt = base_dt + timedelta(days=days)

    if end_dt < base_dt:
        return None, None, 'Expected rental end date cannot be earlier than the delivery date.'
    if days < DEFAULT_MIN_DAYS or days > DEFAULT_MAX_DAYS:
        return (
            None,
            None,
            f'Rental duration must be between {DEFAULT_MIN_DAYS} days and {DEFAULT_MAX_DAYS} days (6 months) from delivery.',
        )
    return end_dt, days, None


def _record_wallet_tx(user, order, tx_type, amount, method, desc):
    return WalletTransaction.objects.create(
        user=user,
        order=order,
        tx_type=tx_type,
        amount=Decimal(str(amount)).quantize(Decimal('0.01')),
        balance_after=user.wallet_balance,
        status='SUCCESS',
        payment_method=method,
        gateway_order_id=f"ord_{uuid.uuid4().hex[:14]}",
        description=desc[:255],
        verified_at=timezone.now(),
    )


def _can_manage_order_as_owner(user, order):
    return is_admin_user(user) or order.device.owner_id == user.user_id


class OrderListCreateAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        scope = (request.query_params.get('scope') or 'customer').strip().lower()
        if scope == 'owner':
            orders = (
                Order.objects.filter(device__owner=request.user)
                .select_related('device', 'device__owner', 'customer')
                .order_by('-order_id')
            )
        else:
            orders = (
                Order.objects.filter(customer=request.user)
                .select_related('device', 'device__owner', 'customer')
                .order_by('-order_id')
            )
        return Response(OrderSerializer(orders, many=True).data)

    def post(self, request):
        data = request.data.copy()
        device_ref = data.get('device')
        if device_ref is None:
            return Response(
                {'detail': 'Device is required.', 'message': 'Device is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        device = _resolve_device(device_ref)
        conflict_err = _check_device_bookable(device, request.user)
        if conflict_err:
            return Response({'message': conflict_err}, status=status.HTTP_409_CONFLICT)

        order_type = (data.get('order_type') or 'RENTAL').upper()
        if order_type not in ('RENTAL', 'SALE'):
            return Response({'message': 'Order type must be RENTAL or SALE.'}, status=status.HTTP_400_BAD_REQUEST)

        handoff = (data.get('handoff') or 'courier').strip().lower()
        proposed_price = data.get('proposed_price')
        negotiation_note = (data.get('negotiation_note') or '').strip()

        if order_type == 'RENTAL':
            est_delivery = _estimated_delivery_date()
            end_dt, days, err = _parse_rental_end_date(
                data.get('end_date') or data.get('requested_end_date'),
                data.get('days') or data.get('rental_days'),
                base_delivery_date=est_delivery,
            )
            if err:
                return Response({'message': err}, status=status.HTTP_400_BAD_REQUEST)

            quote = calculate_rental_quote(device, days, handoff=handoff)
            rental_charge = Decimal(str(quote['rental_charge']))
            deposit = Decimal(str(quote['security_deposit']))
            delivery_fee = Decimal(str(quote['delivery_fee']))

            prop_dec = None
            if proposed_price not in (None, ''):
                try:
                    prop_dec = Decimal(str(proposed_price))
                    if prop_dec < Decimal(str(int(rental_charge * Decimal('0.70')))):
                        return Response(
                            {'message': 'Proposed rental offer cannot be lower than 70% of standard rental charge.'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                except Exception:
                    return Response({'message': 'Invalid proposed price.'}, status=status.HTTP_400_BAD_REQUEST)

            with transaction.atomic():
                Device.objects.select_for_update().get(pk=device.pk)
                conflict_err = _check_device_bookable(device, request.user)
                if conflict_err:
                    return Response({'message': conflict_err}, status=status.HTTP_409_CONFLICT)

                order = Order.objects.create(
                    device=device,
                    customer=request.user,
                    order_type='RENTAL',
                    agreed_price=prop_dec or rental_charge,
                    rental_charge=prop_dec or rental_charge,
                    security_deposit=deposit,
                    delivery_fee=delivery_fee,
                    handoff_method='COURIER' if handoff == 'delivery' else 'PICKUP',
                    status='PENDING',
                    start_date=None,  # Populated ONLY on confirmed delivery
                    end_date=end_dt,
                    requested_end_date=end_dt,
                    rental_days=days,
                    proposed_price=prop_dec,
                    negotiation_note=negotiation_note,
                )
                Delivery.objects.create(
                    order=order,
                    method='COURIER' if handoff == 'delivery' else 'PICKUP',
                    direction='TO_CUSTOMER',
                    status='PENDING',
                    estimated_delivery_date=est_delivery,
                )
                Notification.objects.create(
                    user=request.user,
                    device=device,
                    title=f"{device.title}: Rental request sent ({days}d)",
                    price_text=f"₹{int(round(float(order.agreed_price))):,} + ₹{int(round(float(deposit))):,} deposit",
                    status='Pending Approval',
                )
                if device.owner_id != request.user.user_id:
                    Notification.objects.create(
                        user=device.owner,
                        device=device,
                        title=f"New rental request for {device.title} ({days}d)",
                        price_text=f"₹{int(round(float(order.agreed_price))):,}",
                        status='Action required',
                    )
            return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

        sale_price = device.sale_price or Decimal('0.00')
        if sale_price <= 0:
            return Response({'message': 'This device is not listed for direct purchase.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            Device.objects.select_for_update().get(pk=device.pk)
            conflict_err = _check_device_bookable(device, request.user)
            if conflict_err:
                return Response({'message': conflict_err}, status=status.HTTP_409_CONFLICT)

            order = Order.objects.create(
                device=device,
                customer=request.user,
                order_type='SALE',
                agreed_price=sale_price,
                rental_charge=sale_price,
                handoff_method='COURIER' if handoff == 'delivery' else 'PICKUP',
                status='CONFIRMED',
            )
            Payment.objects.create(
                order=order,
                user=request.user,
                amount=sale_price,
                payment_type='PURCHASE_CHECKOUT',
                paid_at=timezone.now(),
                status='SUCCESS',
            )
            Delivery.objects.create(
                order=order,
                method='COURIER' if handoff == 'delivery' else 'PICKUP',
                direction='TO_CUSTOMER',
                status='PENDING',
                estimated_delivery_date=_estimated_delivery_date(),
            )
            Notification.objects.create(
                user=request.user,
                device=device,
                title=f"{device.title}: Order placed",
                price_text=f"₹{int(round(float(sale_price))):,}",
                status='Confirmed',
            )
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

