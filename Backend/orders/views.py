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

from accounts.models import ChatMessage, Notification
from accounts.views import get_or_create_conversation, is_admin_user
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
COMMITTED_DEVICE_STATUSES = ('PENDING', 'APPROVED', 'CONFIRMED', 'DISPATCHED', 'ACTIVE', 'RETURN_REQUESTED')
USER_OPEN_ORDER_STATUSES = ('PENDING', 'APPROVED', 'CONFIRMED', 'DISPATCHED', 'ACTIVE', 'RETURN_REQUESTED')


def _check_device_bookable(device, user):
    if device.status != 'ACTIVE':
        return 'This device is no longer active.'
    if device.owner_id == user.user_id:
        return 'You cannot rent or purchase your own listed device.'
    if Order.objects.filter(device=device, customer=user, status__in=USER_OPEN_ORDER_STATUSES).exists():
        return f'You already have an active or pending booking for "{device.title}". Manage or cancel it in My rentals.'
    if Order.objects.filter(device=device, status__in=COMMITTED_DEVICE_STATUSES).exists():
        return f'"{device.title}" is currently booked by another renter or pending approval.'
    if Order.objects.filter(device=device, order_type='SALE', status='COMPLETED').exists():
        return f'"{device.title}" has already been sold.'
    return None


def _bookable_error_response(device, user):
    err = _check_device_bookable(device, user)
    if not err:
        return None
    code = status.HTTP_403_FORBIDDEN if device.owner_id == user.user_id else status.HTTP_409_CONFLICT
    return Response({'message': err}, status=code)


def _record_order_chat_event(
    renter,
    device,
    sender,
    recipient,
    body,
    notify_title,
    notify_price='',
    notify_status='Order update',
    msg_type='RENTAL_EVENT',
    proposed_daily_rate=None,
    rental_days=None,
    order_id=None,
):
    if not device or renter.user_id == device.owner_id:
        Notification.objects.create(
            user=recipient,
            device=device,
            notification_type='RENTAL_EVENT',
            title=notify_title,
            price_text=notify_price,
            status=notify_status,
        )
        return None

    conv, _ = get_or_create_conversation(renter, device.owner, device)
    msg = ChatMessage.objects.create(
        conversation=conv,
        sender=sender,
        recipient=recipient,
        device=device,
        message_type=msg_type,
        body=body[:2000],
        original_daily_rate=device.rental_price if proposed_daily_rate is not None else None,
        proposed_daily_rate=proposed_daily_rate,
        rental_days=rental_days,
        offer_status='PENDING' if proposed_daily_rate is not None else 'NONE',
        accepted_order_id=order_id,
    )
    conv.save(update_fields=['updated_at'])
    Notification.objects.create(
        user=recipient,
        device=device,
        conversation_id=conv.conversation_id,
        message_id=msg.message_id,
        notification_type='NEGOTIATION' if proposed_daily_rate is not None else 'RENTAL_EVENT',
        title=notify_title,
        price_text=notify_price,
        status=notify_status,
    )
    return conv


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
        err_resp = _bookable_error_response(device, request.user)
        if err_resp:
            return err_resp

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
                    daily_prop = (Decimal(str(order.agreed_price)) / Decimal(days)).quantize(Decimal('0.01')) if prop_dec else None
                    _record_order_chat_event(
                        renter=request.user,
                        device=device,
                        sender=request.user,
                        recipient=device.owner,
                        body=(
                            f"Sent rental request #{order.order_id} for {days} days "
                            f"(est. return {end_dt.isoformat()}, total ₹{int(round(float(order.agreed_price))):,})."
                            + (f" Note: {negotiation_note}" if negotiation_note else "")
                        ),
                        notify_title=f"New rental request for {device.title} ({days}d)",
                        notify_price=f"₹{int(round(float(order.agreed_price))):,}",
                        notify_status='Action required',
                        msg_type='NEGOTIATION_REQUEST' if daily_prop else 'RENTAL_EVENT',
                        proposed_daily_rate=daily_prop,
                        rental_days=days,
                        order_id=order.order_id,
                    )
            return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

        sale_price = device.sale_price or Decimal('0.00')
        if sale_price <= 0:
            return Response({'message': 'This device is not listed for direct purchase.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            Device.objects.select_for_update().get(pk=device.pk)
            err_resp = _bookable_error_response(device, request.user)
            if err_resp:
                return err_resp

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
                notification_type='RENTAL_EVENT',
                title=f"{device.title}: Order placed",
                price_text=f"₹{int(round(float(sale_price))):,}",
                status='Confirmed',
            )
            _record_order_chat_event(
                renter=request.user,
                device=device,
                sender=request.user,
                recipient=device.owner,
                body=f"Placed purchase order #{order.order_id} for {device.title} (₹{int(round(float(sale_price))):,}).",
                notify_title=f"New purchase order #{order.order_id} for {device.title}",
                notify_price=f"₹{int(round(float(sale_price))):,}",
                notify_status='Confirmed',
                order_id=order.order_id,
            )
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


def _prepare_cart_items(data):
    raw_items = data.get('items')
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        return None, 'Your cart is empty.'

    handoff = (data.get('handoff') or 'pickup').strip().lower()
    promo_code = (data.get('promoCode') or '').strip().upper()
    use_wallet = bool(data.get('useWallet'))
    requested_end_str = (data.get('endDate') or data.get('requestedEndDate') or '').strip()

    est_delivery = _estimated_delivery_date()
    prepared = []
    rental_subtotal = Decimal('0.00')
    sale_subtotal = Decimal('0.00')
    deposit_total = Decimal('0.00')

    for raw in raw_items:
        ref = raw.get('id') or raw.get('device')
        if not ref:
            continue
        device = _resolve_device(ref)
        if device.status != 'ACTIVE':
            return None, f'"{device.title}" is currently unavailable.'

        mode = (raw.get('mode') or 'rent').strip().lower()
        if mode not in ('rent', 'buy'):
            mode = 'rent'

        if mode == 'buy':
            line_total = device.sale_price or Decimal('0.00')
            if line_total <= 0:
                return None, f'"{device.title}" is not available to buy.'
            sale_subtotal += line_total
            prepared.append({
                'device': device,
                'order_type': 'SALE',
                'days': None,
                'end_date': None,
                'rental_charge': line_total,
                'deposit': Decimal('0.00'),
            })
        else:
            item_end = raw.get('endDate') or requested_end_str
            end_dt, days, err = _parse_rental_end_date(
                item_end,
                raw.get('days'),
                base_delivery_date=est_delivery,
            )
            if err:
                return None, err

            quote = calculate_rental_quote(device, days, handoff='pickup')
            line_rental = Decimal(str(quote['rental_charge']))
            line_deposit = Decimal(str(quote['security_deposit']))
            rental_subtotal += line_rental
            deposit_total += line_deposit
            prepared.append({
                'device': device,
                'order_type': 'RENTAL',
                'days': days,
                'end_date': end_dt,
                'rental_charge': line_rental,
                'deposit': line_deposit,
            })

    if not prepared:
        return None, 'No valid items found in cart.'

    subtotal = rental_subtotal + sale_subtotal
    delivery_fee = Decimal('150.00') if handoff == 'delivery' else Decimal('0.00')
    discount_rate = PROMO_RATES.get(promo_code, Decimal('0.00'))
    promo_discount = (subtotal * discount_rate).quantize(Decimal('0.01'))
    total_due = max(Decimal('0.00'), subtotal + delivery_fee - promo_discount + deposit_total)

    return {
        'prepared': prepared,
        'handoff': handoff,
        'promo_code': promo_code,
        'discount_rate': discount_rate,
        'use_wallet': use_wallet,
        'est_delivery': est_delivery,
        'subtotal': subtotal,
        'delivery_fee': delivery_fee,
        'promo_discount': promo_discount,
        'deposit_total': deposit_total,
        'total_due': total_due,
    }, None


def _execute_prepared_checkout(user, summary, payment_method='GATEWAY', gateway_order_id='', gateway_payment_id=''):
    prepared = summary['prepared']
    seen_device_ids = set()
    for item in prepared:
        dev = Device.objects.select_for_update().get(pk=item['device'].pk)
        if dev.pk in seen_device_ids:
            return None, (
                f'Duplicate entry for "{dev.title}" in cart. You can book one unit per device.',
                status.HTTP_409_CONFLICT,
            )
        seen_device_ids.add(dev.pk)
        conflict_err = _check_device_bookable(dev, user)
        if conflict_err:
            code = status.HTTP_403_FORBIDDEN if dev.owner_id == user.user_id else status.HTTP_409_CONFLICT
            return None, (conflict_err, code)

    wallet_used = Decimal('0.00')
    if summary['use_wallet'] and user.wallet_balance > 0:
        wallet_used = min(user.wallet_balance, summary['total_due'])
        user.wallet_balance = (user.wallet_balance - wallet_used).quantize(Decimal('0.01'))
        user.save(update_fields=['wallet_balance'])

    remaining_payable = max(Decimal('0.00'), summary['total_due'] - wallet_used)
    created_orders = []
    remaining_wallet_alloc = wallet_used
    delivery_fee = summary['delivery_fee']
    discount_rate = summary['discount_rate']
    handoff = summary['handoff']
    est_delivery = summary['est_delivery']
    promo_code = summary['promo_code']

    for idx, item in enumerate(prepared):
        item_total = item['rental_charge'] + item['deposit'] + (delivery_fee if idx == 0 else Decimal('0.00'))
        item_promo = (item['rental_charge'] * discount_rate).quantize(Decimal('0.01'))
        net_item = max(Decimal('0.00'), item_total - item_promo)
        item_wallet = min(remaining_wallet_alloc, net_item)
        remaining_wallet_alloc -= item_wallet

        order = Order.objects.create(
            device=item['device'],
            customer=user,
            order_type=item['order_type'],
            agreed_price=item['rental_charge'],
            rental_charge=item['rental_charge'],
            security_deposit=item['deposit'],
            delivery_fee=delivery_fee if idx == 0 else Decimal('0.00'),
            promo_discount=item_promo,
            wallet_used=item_wallet,
            promo_code=promo_code if item_promo > 0 else '',
            handoff_method='COURIER' if handoff == 'delivery' else 'PICKUP',
            status='PENDING' if item['order_type'] == 'RENTAL' else 'CONFIRMED',
            start_date=None,
            end_date=item['end_date'],
            requested_end_date=item['end_date'],
            rental_days=item['days'],
        )

        if item_wallet > 0:
            _record_wallet_tx(
                user,
                order,
                'RENTAL_PAYMENT' if item['order_type'] == 'RENTAL' else 'PURCHASE_PAYMENT',
                item_wallet,
                'WALLET',
                f"{item['device'].title} checkout (Order #{order.order_id})",
            )

        Payment.objects.create(
            order=order,
            user=user,
            amount=net_item,
            payment_type=f"{'RENTAL' if item['order_type'] == 'RENTAL' else 'PURCHASE'}_{payment_method}"[:30],
            paid_at=timezone.now(),
            status='SUCCESS',
        )
        Delivery.objects.create(
            order=order,
            method='COURIER' if handoff == 'delivery' else 'PICKUP',
            direction='TO_CUSTOMER',
            status='PENDING',
            estimated_delivery_date=est_delivery,
        )

        status_text = (
            f"Request submitted ({item['days']}d, starts on delivery)"
            if item['order_type'] == 'RENTAL'
            else 'Order confirmed'
        )
        Notification.objects.create(
            user=user,
            device=item['device'],
            title=f"{item['device'].title}: {status_text}",
            price_text=f"₹{int(round(float(item['rental_charge']))):,}",
            status='Pending Approval' if item['order_type'] == 'RENTAL' else 'Confirmed',
        )
        if item['device'].owner_id != user.user_id:
            order_desc = 'purchase' if item['order_type'] == 'SALE' else f"{item['days']}-day rental"
            _record_order_chat_event(
                renter=user,
                device=item['device'],
                sender=user,
                recipient=item['device'].owner,
                body=f"Placed {order_desc} order #{order.order_id} (₹{int(round(float(item['rental_charge']))):,}).",
                notify_title=f"Booking request for {item['device'].title} (Order #{order.order_id})",
                notify_price=f"₹{int(round(float(item['rental_charge']))):,}",
                notify_status='Action required',
                rental_days=item['days'] if item['order_type'] == 'RENTAL' else None,
                order_id=order.order_id,
            )
        created_orders.append(order.order_id)

    return {
        'created_orders': created_orders,
        'wallet_used': wallet_used,
        'remaining_payable': remaining_payable,
        'gateway_order_id': gateway_order_id,
        'gateway_payment_id': gateway_payment_id,
    }, None


class CartCheckoutAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        summary, err = _prepare_cart_items(request.data)
        if err:
            return Response({'message': err}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            UserModel = get_user_model()
            user = UserModel.objects.select_for_update().get(pk=request.user.pk)
            res, exec_err = _execute_prepared_checkout(user, summary, payment_method='DIRECT')
            if exec_err:
                return Response({'message': exec_err[0]}, status=exec_err[1])

        return Response(
            {
                'message': f"Submitted booking #{', #'.join(str(x) for x in res['created_orders'])}. Rental period begins when delivery is confirmed.",
                'order_ids': res['created_orders'],
                'estimated_delivery_date': summary['est_delivery'].isoformat(),
                'subtotal': float(summary['subtotal']),
                'delivery_fee': float(summary['delivery_fee']),
                'promo_discount': float(summary['promo_discount']),
                'wallet_used': float(res['wallet_used']),
                'deposit': float(summary['deposit_total']),
                'total_payable': float(res['remaining_payable']),
                'wallet_balance': float(user.wallet_balance),
            },
            status=status.HTTP_201_CREATED,
        )


class CheckoutInitiateAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        summary, err = _prepare_cart_items(request.data)
        if err:
            return Response({'message': err}, status=status.HTTP_400_BAD_REQUEST)

        seen_ids = set()
        for item in summary['prepared']:
            dev = item['device']
            if dev.pk in seen_ids:
                return Response(
                    {'message': f'Duplicate entry for "{dev.title}" in cart. You can book one unit per device.'},
                    status=status.HTTP_409_CONFLICT,
                )
            seen_ids.add(dev.pk)
            err_resp = _bookable_error_response(dev, request.user)
            if err_resp:
                return err_resp

        method = (request.data.get('payment_method') or 'UPI').strip().upper()
        if method not in ('UPI', 'NETBANKING', 'CARD_TOKENIZED', 'WALLET'):
            method = 'UPI'

        user_wallet = Decimal(str(request.user.wallet_balance or 0))
        wallet_used = min(user_wallet, summary['total_due']) if summary['use_wallet'] and user_wallet > 0 else Decimal('0.00')
        payable = max(Decimal('0.00'), summary['total_due'] - wallet_used)

        snapshot = [
            {
                'device_id': item['device'].device_id,
                'slug': item['device'].slug,
                'name': item['device'].title,
                'mode': 'buy' if item['order_type'] == 'SALE' else 'rent',
                'days': item['days'],
                'endDate': item['end_date'].isoformat() if item['end_date'] else None,
                'rental_charge': float(item['rental_charge']),
                'deposit': float(item['deposit']),
            }
            for item in summary['prepared']
        ]

        gateway_order_id = f"chk_{uuid.uuid4().hex[:14]}"
        session = CheckoutSession.objects.create(
            user=request.user,
            gateway_order_id=gateway_order_id,
            payment_method='WALLET' if payable == 0 else method,
            status='PENDING',
            handoff=summary['handoff'],
            promo_code=summary['promo_code'],
            subtotal=summary['subtotal'],
            delivery_fee=summary['delivery_fee'],
            promo_discount=summary['promo_discount'],
            deposit_total=summary['deposit_total'],
            wallet_used=wallet_used,
            payable_amount=payable,
            items_snapshot=snapshot,
        )

        return Response(
            {
                'gateway_order_id': gateway_order_id,
                'amount_paise': int(payable * 100),
                'currency': 'INR',
                'provider': 'razorpay' if settings.RAZORPAY_KEY_ID else 'rentit_verified_gateway',
                'key_id': settings.RAZORPAY_KEY_ID or None,
                'estimated_delivery_date': summary['est_delivery'].isoformat(),
                'breakdown': {
                    'subtotal': float(summary['subtotal']),
                    'delivery_fee': float(summary['delivery_fee']),
                    'promo_discount': float(summary['promo_discount']),
                    'deposit': float(summary['deposit_total']),
                    'wallet_used': float(wallet_used),
                    'payable_amount': float(payable),
                },
                'items': snapshot,
                'session_id': session.session_id,
            },
            status=status.HTTP_201_CREATED,
        )


def _finalize_checkout_payment(gateway_order_id, payment_id, signature, user, method='UPI', label=''):
    import hmac

    with transaction.atomic():
        cs = CheckoutSession.objects.select_for_update().filter(gateway_order_id=gateway_order_id).first()
        if not cs:
            return None, ('Checkout payment session not found.', status.HTTP_404_NOT_FOUND)
        if cs.user_id != user.user_id:
            return None, ('You are not authorized for this checkout session.', status.HTTP_403_FORBIDDEN)

        if cs.status == 'SUCCESS':
            return {
                'message': f"Payment already verified. Orders #{', #'.join(str(x) for x in cs.created_order_ids)}.",
                'order_ids': cs.created_order_ids,
                'gateway_order_id': cs.gateway_order_id,
                'gateway_payment_id': cs.gateway_payment_id,
                'payment_method': cs.payment_method,
                'wallet_balance': float(user.wallet_balance),
            }, None

        if cs.status == 'FAILED':
            return None, ('This payment attempt already failed. Please initiate a fresh checkout.', status.HTTP_400_BAD_REQUEST)

        expected = _sign_payment(cs.gateway_order_id, payment_id)
        if not signature or not hmac.compare_digest(expected, str(signature)):
            cs.status = 'FAILED'
            cs.gateway_payment_id = payment_id or ''
            cs.failure_reason = 'Gateway signature verification failed.'
            cs.save(update_fields=['status', 'gateway_payment_id', 'failure_reason'])
            return None, ('Payment signature verification failed.', status.HTTP_400_BAD_REQUEST)

        UserModel = get_user_model()
        locked_user = UserModel.objects.select_for_update().get(pk=user.pk)

        reconstructed_payload = {
            'items': [
                {'id': it.get('slug') or it.get('device_id'), 'mode': it.get('mode'), 'endDate': it.get('endDate'), 'days': it.get('days')}
                for it in (cs.items_snapshot or [])
            ],
            'handoff': cs.handoff,
            'promoCode': cs.promo_code,
            'useWallet': cs.wallet_used > 0,
        }
        summary, prep_err = _prepare_cart_items(reconstructed_payload)
        if prep_err:
            cs.status = 'FAILED'
            cs.failure_reason = prep_err[:255]
            cs.save(update_fields=['status', 'failure_reason'])
            return None, (prep_err, status.HTTP_400_BAD_REQUEST)

        res, exec_err = _execute_prepared_checkout(
            locked_user,
            summary,
            payment_method=method,
            gateway_order_id=cs.gateway_order_id,
            gateway_payment_id=payment_id,
        )
        if exec_err:
            cs.status = 'FAILED'
            cs.failure_reason = exec_err[0][:255]
            cs.save(update_fields=['status', 'failure_reason'])
            return None, exec_err

        cs.status = 'SUCCESS'
        cs.payment_method = method
        cs.payment_label = label[:120]
        cs.gateway_payment_id = payment_id
        cs.gateway_signature = signature
        cs.created_order_ids = res['created_orders']
        cs.verified_at = timezone.now()
        cs.save(
            update_fields=[
                'status',
                'payment_method',
                'payment_label',
                'gateway_payment_id',
                'gateway_signature',
                'created_order_ids',
                'verified_at',
            ]
        )

        return {
            'message': f"Payment verified! Booking #{', #'.join(str(x) for x in res['created_orders'])} submitted.",
            'order_ids': res['created_orders'],
            'gateway_order_id': cs.gateway_order_id,
            'gateway_payment_id': payment_id,
            'payment_method': method,
            'payment_label': label,
            'estimated_delivery_date': summary['est_delivery'].isoformat(),
            'subtotal': float(summary['subtotal']),
            'delivery_fee': float(summary['delivery_fee']),
            'promo_discount': float(summary['promo_discount']),
            'wallet_used': float(res['wallet_used']),
            'deposit': float(summary['deposit_total']),
            'total_paid': float(res['remaining_payable']),
            'wallet_balance': float(locked_user.wallet_balance),
        }, None


class CheckoutConfirmAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        gateway_order_id = (request.data.get('gateway_order_id') or '').strip()
        outcome = (request.data.get('outcome') or 'SUCCESS').strip().upper()
        method = (request.data.get('payment_method') or 'UPI').strip().upper()
        label = (request.data.get('payment_label') or '').strip()

        if method not in ('UPI', 'NETBANKING', 'CARD_TOKENIZED', 'WALLET'):
            return Response({'message': 'Select a valid payment method.'}, status=status.HTTP_400_BAD_REQUEST)
        if not gateway_order_id:
            return Response({'message': 'gateway_order_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        cs = CheckoutSession.objects.filter(gateway_order_id=gateway_order_id, user=request.user).first()
        if not cs:
            return Response({'message': 'Checkout session not found.'}, status=status.HTTP_404_NOT_FOUND)

        if outcome == 'FAILED':
            with transaction.atomic():
                locked = CheckoutSession.objects.select_for_update().get(pk=cs.pk)
                if locked.status == 'PENDING':
                    locked.status = 'FAILED'
                    locked.payment_method = method
                    locked.failure_reason = 'Payment declined by user/bank during checkout.'
                    locked.save(update_fields=['status', 'payment_method', 'failure_reason'])
            return Response(
                {'message': 'Payment declined. No orders were placed and wallet balance was not charged.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if settings.RAZORPAY_KEY_ID and cs.payable_amount > 0:
            return Response(
                {'message': 'Live gateway mode requires Razorpay signature verification via /api/checkout/verify.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if cs.payable_amount == 0:
            method = 'WALLET'
            label = 'RentIT Wallet Credits'

        payment_id = f"pay_{uuid.uuid4().hex[:14]}"
        signature = _sign_payment(gateway_order_id, payment_id)
        data, err = _finalize_checkout_payment(gateway_order_id, payment_id, signature, request.user, method=method, label=label)
        if err:
            return Response({'message': err[0]}, status=err[1])
        return Response(data, status=status.HTTP_201_CREATED)


class CheckoutVerifyAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        gateway_order_id = (request.data.get('gateway_order_id') or request.data.get('razorpay_order_id') or '').strip()
        payment_id = (request.data.get('gateway_payment_id') or request.data.get('razorpay_payment_id') or '').strip()
        signature = (request.data.get('gateway_signature') or request.data.get('razorpay_signature') or '').strip()
        method = (request.data.get('payment_method') or 'UPI').strip().upper()
        label = (request.data.get('payment_label') or '').strip()

        if not gateway_order_id or not payment_id or not signature:
            return Response({'message': 'Missing payment verification credentials.'}, status=status.HTTP_400_BAD_REQUEST)

        data, err = _finalize_checkout_payment(gateway_order_id, payment_id, signature, request.user, method=method, label=label)
        if err:
            return Response({'message': err[0]}, status=err[1])
        return Response(data, status=status.HTTP_201_CREATED)


class OrderActionAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, order_id, action):
        action = action.strip().lower()
        with transaction.atomic():
            order = get_object_or_404(
                Order.objects.select_for_update().select_related('device', 'customer', 'device__owner'),
                pk=order_id,
            )

            if action == 'approve':
                if not _can_manage_order_as_owner(request.user, order):
                    return Response({'message': 'Only the device owner or admin can approve bookings.'}, status=status.HTTP_403_FORBIDDEN)
                if order.status != 'PENDING':
                    return Response({'message': f'Cannot approve order in status {order.get_status_display()}.'}, status=status.HTTP_400_BAD_REQUEST)
                order.status = 'APPROVED'
                order.save(update_fields=['status'])
                # Decline any competing pending requests for the same single device
                competing = Order.objects.select_for_update().filter(
                    device=order.device,
                    status='PENDING',
                ).exclude(pk=order.pk)
                UserModel = get_user_model()
                for comp in competing:
                    comp.status = 'REJECTED'
                    comp.save(update_fields=['status'])
                    if comp.wallet_used > 0:
                        c_user = UserModel.objects.select_for_update().get(pk=comp.customer_id)
                        c_user.wallet_balance = (c_user.wallet_balance + comp.wallet_used).quantize(Decimal('0.01'))
                        c_user.save(update_fields=['wallet_balance'])
                        _record_wallet_tx(c_user, comp, 'REVERSAL', comp.wallet_used, 'WALLET', f'Refund for declined competing Order #{comp.order_id}')
                    Notification.objects.create(
                        user=comp.customer,
                        device=order.device,
                        title=f"{order.device.title}: Reserved by another renter",
                        price_text=f"Order #{comp.order_id}",
                        status='Declined',
                    )
                _record_order_chat_event(
                    renter=order.customer,
                    device=order.device,
                    sender=request.user,
                    recipient=order.customer,
                    body=f"Owner approved Order #{order.order_id} for {order.device.title}. Preparing dispatch.",
                    notify_title=f"{order.device.title}: Owner approved your request",
                    notify_price=f"Order #{order.order_id}",
                    notify_status='Approved',
                    order_id=order.order_id,
                )

            elif action == 'cancel':
                if order.customer_id != request.user.user_id and not is_admin_user(request.user):
                    return Response({'message': 'Only the customer can cancel this booking.'}, status=status.HTTP_403_FORBIDDEN)
                if order.status not in ('PENDING', 'APPROVED'):
                    return Response({'message': f'Cannot cancel order in status {order.get_status_display()}.'}, status=status.HTTP_400_BAD_REQUEST)
                order.status = 'CANCELLED'
                order.save(update_fields=['status'])
                if order.wallet_used > 0:
                    UserModel = get_user_model()
                    cust = UserModel.objects.select_for_update().get(pk=order.customer_id)
                    cust.wallet_balance = (cust.wallet_balance + order.wallet_used).quantize(Decimal('0.01'))
                    cust.save(update_fields=['wallet_balance'])
                    _record_wallet_tx(cust, order, 'REVERSAL', order.wallet_used, 'WALLET', f'Refund for cancelled Order #{order.order_id}')
                _record_order_chat_event(
                    renter=order.customer,
                    device=order.device,
                    sender=request.user,
                    recipient=order.device.owner if request.user.user_id == order.customer_id else order.customer,
                    body=f"Booking Order #{order.order_id} for {order.device.title} was cancelled.",
                    notify_title=f"{order.device.title}: Booking cancelled",
                    notify_price=f"Order #{order.order_id}",
                    notify_status='Cancelled',
                    order_id=order.order_id,
                )

            elif action == 'reject':
                if not _can_manage_order_as_owner(request.user, order):
                    return Response({'message': 'Only the device owner or admin can reject bookings.'}, status=status.HTTP_403_FORBIDDEN)
                if order.status not in ('PENDING', 'APPROVED'):
                    return Response({'message': f'Cannot reject order in status {order.get_status_display()}.'}, status=status.HTTP_400_BAD_REQUEST)
                order.status = 'REJECTED'
                order.save(update_fields=['status'])
                if order.wallet_used > 0:
                    UserModel = get_user_model()
                    cust = UserModel.objects.select_for_update().get(pk=order.customer_id)
                    cust.wallet_balance = (cust.wallet_balance + order.wallet_used).quantize(Decimal('0.01'))
                    cust.save(update_fields=['wallet_balance'])
                    _record_wallet_tx(cust, order, 'REVERSAL', order.wallet_used, 'WALLET', f'Refund for rejected Order #{order.order_id}')
                _record_order_chat_event(
                    renter=order.customer,
                    device=order.device,
                    sender=request.user,
                    recipient=order.customer,
                    body=f"Booking request Order #{order.order_id} for {order.device.title} was declined by owner.",
                    notify_title=f"{order.device.title}: Booking request declined",
                    notify_price=f"Order #{order.order_id}",
                    notify_status='Rejected',
                    order_id=order.order_id,
                )

            elif action == 'dispatch':
                if not _can_manage_order_as_owner(request.user, order):
                    return Response({'message': 'Owner or admin permissions required.'}, status=status.HTTP_403_FORBIDDEN)
                if order.status not in ('APPROVED', 'CONFIRMED'):
                    return Response({'message': 'Order must be approved or confirmed before dispatch.'}, status=status.HTTP_400_BAD_REQUEST)
                order.status = 'DISPATCHED'
                order.save(update_fields=['status'])
                delivery = order.deliveries.filter(direction='TO_CUSTOMER').order_by('-delivery_id').first()
                if delivery:
                    delivery.status = 'IN_TRANSIT'
                    delivery.tracking_number = delivery.tracking_number or f"TRK-{order.order_id:05d}"
                    delivery.save(update_fields=['status', 'tracking_number'])
                Notification.objects.create(
                    user=order.customer,
                    device=order.device,
                    title=f"{order.device.title}: Out for delivery",
                    price_text=f"Order #{order.order_id}",
                    status='Dispatched',
                )

            elif action == 'deliver':
                if not (_can_manage_order_as_owner(request.user, order) or order.customer_id == request.user.user_id):
                    return Response({'message': 'Not authorized for this order.'}, status=status.HTTP_403_FORBIDDEN)
                if order.status not in ('APPROVED', 'CONFIRMED', 'DISPATCHED'):
                    return Response({'message': 'Order must be approved or out for delivery before marking delivered.'}, status=status.HTTP_400_BAD_REQUEST)

                raw_dt = (request.data.get('deliveryDate') or '').strip()
                if raw_dt:
                    try:
                        delivered_date = date.fromisoformat(raw_dt)
                    except ValueError:
                        return Response({'message': 'Invalid deliveryDate (expected YYYY-MM-DD).'}, status=status.HTTP_400_BAD_REQUEST)
                else:
                    delivered_date = date.today()

                order.confirmed_delivery_date = delivered_date
                order.start_date = delivered_date
                if order.order_type == 'RENTAL':
                    days = max(DEFAULT_MIN_DAYS, min(DEFAULT_MAX_DAYS, int(order.rental_days or DEFAULT_MIN_DAYS)))
                    order.rental_days = days
                    order.end_date = delivered_date + timedelta(days=days)
                    order.status = 'ACTIVE'
                else:
                    order.status = 'COMPLETED'
                order.save()

                delivery = order.deliveries.filter(direction='TO_CUSTOMER').order_by('-delivery_id').first()
                if delivery:
                    delivery.status = 'DELIVERED'
                    delivery.delivered_at = timezone.now()
                    delivery.save(update_fields=['status', 'delivered_at'])

                Notification.objects.create(
                    user=order.customer,
                    device=order.device,
                    title=f"{order.device.title}: Delivered! Rental starts {delivered_date.isoformat()}",
                    price_text=f"Return by {order.end_date.isoformat()}" if order.end_date else 'Delivered',
                    status='Active' if order.order_type == 'RENTAL' else 'Delivered',
                )

            elif action == 'update-end-date':
                if order.customer_id != request.user.user_id and not is_admin_user(request.user):
                    return Response({'message': 'Not authorized to modify this rental.'}, status=status.HTTP_403_FORBIDDEN)
                if order.order_type != 'RENTAL' or order.status not in ('PENDING', 'APPROVED', 'DISPATCHED', 'ACTIVE'):
                    return Response({'message': 'End date can only be changed on open rental bookings.'}, status=status.HTTP_400_BAD_REQUEST)

                base_dt = order.confirmed_delivery_date or order.start_date or _estimated_delivery_date()
                end_dt, days, err = _parse_rental_end_date(request.data.get('endDate'), base_delivery_date=base_dt)
                if err:
                    return Response({'message': err}, status=status.HTTP_400_BAD_REQUEST)

                quote = calculate_rental_quote(order.device, days, handoff='pickup')
                order.end_date = end_dt
                order.requested_end_date = end_dt
                order.rental_days = days
                order.rental_charge = Decimal(str(quote['rental_charge']))
                order.agreed_price = order.rental_charge
                order.save(update_fields=['end_date', 'requested_end_date', 'rental_days', 'rental_charge', 'agreed_price'])

            elif action == 'request-return':
                if order.customer_id != request.user.user_id and not is_admin_user(request.user):
                    return Response({'message': 'Only the customer can request a return.'}, status=status.HTTP_403_FORBIDDEN)
                if order.status not in ('ACTIVE', 'COMPLETED'):
                    return Response({'message': 'Returns can only be requested on delivered/active orders.'}, status=status.HTTP_400_BAD_REQUEST)
                reason = (request.data.get('reason') or '').strip()
                if order.order_type == 'SALE' and not reason:
                    return Response({'message': 'Describe why you are returning this purchased device (e.g. not as described).'}, status=status.HTTP_400_BAD_REQUEST)
                order.status = 'RETURN_REQUESTED'
                order.return_reason = reason or 'Standard rental return'
                order.save(update_fields=['status', 'return_reason'])
                Delivery.objects.create(
                    order=order,
                    method=order.handoff_method if order.handoff_method in ('PICKUP', 'COURIER') else 'COURIER',
                    direction='TO_OWNER',
                    status='PENDING',
                )
                Notification.objects.create(
                    user=order.device.owner,
                    device=order.device,
                    title=f"{order.device.title}: Return requested (Order #{order.order_id})",
                    price_text=order.return_reason[:60],
                    status='Return requested',
                )

            elif action == 'complete':
                if not _can_manage_order_as_owner(request.user, order):
                    return Response({'message': 'Only the device owner or admin can inspect and complete a return.'}, status=status.HTTP_403_FORBIDDEN)
                if order.status not in ('ACTIVE', 'RETURN_REQUESTED'):
                    return Response({'message': 'Order must be active or return-requested to complete.'}, status=status.HTTP_400_BAD_REQUEST)

                try:
                    deduction = Decimal(str(request.data.get('deductionAmount') or 0)).quantize(Decimal('0.01'))
                except Exception:
                    return Response({'message': 'Invalid deduction amount.'}, status=status.HTTP_400_BAD_REQUEST)

                if deduction < 0 or deduction > order.security_deposit:
                    return Response(
                        {'message': f'Deduction must be between ₹0 and security deposit (₹{order.security_deposit}).'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                refund = (order.security_deposit - deduction).quantize(Decimal('0.01'))
                UserModel = get_user_model()
                cust = UserModel.objects.select_for_update().get(pk=order.customer_id)
                if refund > 0:
                    cust.wallet_balance = (cust.wallet_balance + refund).quantize(Decimal('0.01'))
                    cust.save(update_fields=['wallet_balance'])
                    _record_wallet_tx(
                        cust,
                        order,
                        'DEPOSIT_REFUND',
                        refund,
                        'WALLET',
                        f'Security deposit refund for Order #{order.order_id} ({order.device.title})',
                    )
                if deduction > 0:
                    _record_wallet_tx(
                        cust,
                        order,
                        'DEPOSIT_DEDUCTION',
                        deduction,
                        'WALLET',
                        f'Damage/late deduction for Order #{order.order_id}: {(request.data.get("notes") or "Inspection finding")[:80]}',
                    )

                order.status = 'COMPLETED'
                order.deposit_refunded = refund
                order.deposit_deducted = deduction
                order.save(update_fields=['status', 'deposit_refunded', 'deposit_deducted'])
                ret_del = order.deliveries.filter(direction='TO_OWNER').order_by('-delivery_id').first()
                if ret_del:
                    ret_del.status = 'DELIVERED'
                    ret_del.delivered_at = timezone.now()
                    ret_del.condition_notes = (request.data.get('notes') or '').strip()
                    ret_del.save(update_fields=['status', 'delivered_at', 'condition_notes'])

                Notification.objects.create(
                    user=cust,
                    device=order.device,
                    title=f"{order.device.title}: Return settled · Deposit refunded ₹{int(round(float(refund))):,}",
                    price_text=f"Deducted ₹{int(round(float(deduction))):,}",
                    status='Completed',
                )
            else:
                return Response({'message': f'Unknown order action "{action}".'}, status=status.HTTP_400_BAD_REQUEST)

        return Response(OrderSerializer(order).data)
