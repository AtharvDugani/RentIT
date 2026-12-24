from decimal import Decimal, InvalidOperation
from django.contrib.auth import authenticate, login, logout
from django.core.mail import send_mail
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from devices.models import Device
from orders.models import Order
from .models import ChatMessage, Notification, User, WishlistItem
from .serializers import UserRegistrationSerializer


def frontend_role(user):
    if not user or not user.is_authenticated:
        return 'user'
    if user.is_superuser or user.role == 'SUPERADMIN':
        return 'superadmin'
    if user.is_staff or user.role == 'ADMIN':
        return 'admin'
    return 'user'


def is_admin_user(user):
    return frontend_role(user) in ('admin', 'superadmin')


def is_superadmin_user(user):
    return frontend_role(user) == 'superadmin'


def serialize_user_payload(user):
    return {
        'user_id': user.user_id,
        'id': user.user_id,
        'name': user.name,
        'first_name': user.first_name,
        'last_name': user.last_name,
        'email': user.email,
        'phone': user.phone,
        'address': user.address or '',
        'role': frontend_role(user),
        'wallet_balance': float(user.wallet_balance),
    }


def _fmt_inr(amount):
    try:
        val = int(round(float(amount or 0)))
    except (TypeError, ValueError):
        val = 0
    return f"₹{val:,}"


class UserRegistrationAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = UserRegistrationSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            login(request, user)
            return Response(
                {
                    'message': 'Registration successful',
                    'user_id': user.user_id,
                    'name': user.name,
                    'email': user.email,
                    'user': serialize_user_payload(user),
                },
                status=status.HTTP_201_CREATED,
            )
        first_err = next(iter(serializer.errors.values()), ['Invalid registration details.'])
        msg = first_err[0] if isinstance(first_err, list) and first_err else 'Invalid registration details.'
        return Response({'message': str(msg), **serializer.errors}, status=status.HTTP_400_BAD_REQUEST)


class AuthLoginAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').strip()
        password = request.data.get('password') or ''
        if not email or not password:
            return Response(
                {'message': 'Enter your email address and password to continue.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = authenticate(request, username=email, password=password)
        if user is None or not user.is_active:
            return Response(
                {'message': 'Invalid email address or password.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        login(request, user)
        return Response({'user': serialize_user_payload(user)})


class AuthLogoutAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        logout(request)
        return Response({'message': 'Signed out.'})


class MeAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        payload = serialize_user_payload(request.user)
        return Response({**payload, 'user': payload})

    def patch(self, request):
        user = request.user
        name = (request.data.get('name') or '').strip()
        phone = (request.data.get('phone') or '').strip()
        address = (request.data.get('address') or '').strip()

        update_fields = []
        if name:
            user.name = name[:100]
            parts = user.name.split(None, 1)
            user.first_name = parts[0]
            user.last_name = parts[1] if len(parts) > 1 else ''
            update_fields.extend(['name', 'first_name', 'last_name'])
        if 'phone' in request.data:
            if not phone:
                return Response({'message': 'Phone number cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
            user.phone = phone[:15]
            update_fields.append('phone')
        if 'address' in request.data:
            user.address = address
            update_fields.append('address')

        if update_fields:
            user.save(update_fields=update_fields)

        payload = serialize_user_payload(user)
        return Response({'message': 'Profile updated.', **payload, 'user': payload})


class AdminMeAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response(
                {'message': 'Authentication required.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if not is_admin_user(request.user):
            return Response(
                {'message': 'Only admin or superadmin accounts can access this console.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response({'user': serialize_user_payload(request.user)})


class AdminUsersAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response(
                {'message': 'Authentication required.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if not is_superadmin_user(request.user):
            return Response(
                {'message': 'Superadmin permissions required.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        users = [serialize_user_payload(u) for u in User.objects.order_by('user_id')]
        return Response(users)


class AdminUserRoleAPIView(APIView):
    permission_classes = [AllowAny]

    def patch(self, request, user_id):
        if not request.user or not request.user.is_authenticated:
            return Response(
                {'message': 'Authentication required.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if not is_superadmin_user(request.user):
            return Response(
                {'message': 'Superadmin permissions required.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        target = get_object_or_404(User, pk=user_id)
        next_role = (request.data.get('role') or '').strip().lower()
        if next_role not in ('user', 'admin', 'superadmin'):
            return Response(
                {'message': 'Role must be user, admin, or superadmin.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if target.user_id == request.user.user_id and next_role != 'superadmin':
            return Response(
                {'message': 'You cannot remove your own superadmin role.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if next_role == 'superadmin':
            target.role = 'SUPERADMIN'
            target.is_staff = True
            target.is_superuser = True
        elif next_role == 'admin':
            target.role = 'ADMIN'
            target.is_staff = True
            target.is_superuser = False
        else:
            target.role = 'CUSTOMER'
            target.is_staff = False
            target.is_superuser = False

        target.save(update_fields=['role', 'is_staff', 'is_superuser'])
        return Response(serialize_user_payload(target))


class AccountActivityAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        user = request.user
        orders = Order.objects.filter(customer=user).select_related('device').order_by('-order_id')

        rentals = []
        purchases = []
        for o in orders:
            dev_ref = o.device.slug or str(o.device.device_id)
            delivery = o.deliveries.filter(direction='TO_CUSTOMER').order_by('-delivery_id').first()
            start_str = o.start_date.isoformat() if o.start_date else None
            end_str = o.end_date.isoformat() if o.end_date else None
            date_text = (
                f"{start_str} → {end_str}"
                if start_str and end_str
                else (f"Ends {end_str} (starts on delivery)" if end_str else f'Order #{o.order_id}')
            )
            entry = {
                'id': dev_ref,
                'order_id': o.order_id,
                'name': o.device.title,
                'price': _fmt_inr(o.rental_charge or o.agreed_price),
                'deposit': float(o.security_deposit or 0),
                'deposit_refunded': float(o.deposit_refunded or 0),
                'deposit_deducted': float(o.deposit_deducted or 0),
                'status': o.get_status_display(),
                'status_code': o.status,
                'delivery_status': delivery.status if delivery else 'PENDING',
                'start_date': start_str,
                'end_date': end_str,
                'rental_days': o.rental_days,
                'return_reason': o.return_reason,
                'date': date_text,
            }
            if o.order_type == 'RENTAL':
                rentals.append(entry)
            else:
                purchases.append(entry)

        owner_orders = [
            {
                'id': o.device.slug or str(o.device.device_id),
                'order_id': o.order_id,
                'name': o.device.title,
                'customer_name': o.customer.name,
                'customer_email': o.customer.email,
                'order_type': o.order_type,
                'price': _fmt_inr(o.rental_charge or o.agreed_price),
                'deposit': float(o.security_deposit or 0),
                'status': o.get_status_display(),
                'status_code': o.status,
                'start_date': o.start_date.isoformat() if o.start_date else None,
                'end_date': o.end_date.isoformat() if o.end_date else None,
                'rental_days': o.rental_days,
                'return_reason': o.return_reason,
            }
            for o in Order.objects.filter(device__owner=user).select_related('device', 'customer').order_by('-order_id')[:50]
        ]

        listings = [
            {
                'id': d.slug or str(d.device_id),
                'device_id': d.device_id,
                'name': d.title,
                'category': d.category.category_name,
                'price': f"{_fmt_inr(d.rental_price)} / day",
                'status': 'Live listing' if d.status == 'ACTIVE' else 'Hidden',
                'date': d.location or 'India',
            }
            for d in Device.objects.filter(owner=user).exclude(status='DELETED').select_related('category').order_by('-device_id')
        ]

        wishlist = [
            {
                'id': w.device.slug or str(w.device.device_id),
                'name': w.device.title,
                'price': f"{_fmt_inr(w.device.rental_price)} / day",
                'status': 'Saved',
                'date': w.created_at.strftime('%d/%m/%Y'),
            }
            for w in WishlistItem.objects.filter(user=user).exclude(device__status='DELETED').select_related('device')
        ]

        notifications = [
            {
                'id': (n.device.slug or str(n.device.device_id)) if n.device else '',
                'name': n.title,
                'price': n.price_text,
                'status': n.status,
                'date': n.created_at.strftime('%d/%m/%Y'),
            }
            for n in Notification.objects.filter(user=user)[:50]
        ]

        return Response({
            'wallet_balance': float(user.wallet_balance),
            'rentals': rentals,
            'orders': purchases,
            'owner_orders': owner_orders,
            'listings': listings,
            'wishlist': wishlist,
            'notifications': notifications,
        })


class WishlistAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({'items': []})
        items = WishlistItem.objects.filter(user=request.user).exclude(device__status='DELETED').select_related('device')
        return Response({'items': [w.device.slug or str(w.device.device_id) for w in items]})

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        ref = str(request.data.get('device') or '').strip()
        if not ref:
            return Response({'message': 'Device is required.'}, status=status.HTTP_400_BAD_REQUEST)

        device = Device.objects.exclude(status='DELETED').filter(slug=ref).first()
        if not device and ref.isdigit():
            device = Device.objects.exclude(status='DELETED').filter(pk=int(ref)).first()
        if not device:
            return Response({'message': 'Device not found.'}, status=status.HTTP_404_NOT_FOUND)

        item, created = WishlistItem.objects.get_or_create(user=request.user, device=device)
        if created:
            Notification.objects.create(
                user=request.user,
                device=device,
                title=f"{device.title}: Saved to wishlist",
                price_text=f"{_fmt_inr(device.rental_price)} / day",
                status='Saved',
            )
        return Response(
            {
                'id': device.slug or str(device.device_id),
                'name': device.title,
                'saved': True,
                'created': created,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request, ref=None):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        target_ref = str(ref or request.query_params.get('device') or '').strip()
        device = Device.objects.filter(slug=target_ref).first()
        if not device and target_ref.isdigit():
            device = Device.objects.filter(pk=int(target_ref)).first()
        if device:
            WishlistItem.objects.filter(user=request.user, device=device).delete()
        return Response({'saved': False})


class DemoLoginAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        user, created = User.objects.get_or_create(
            email='demo.user@rentit.in',
            defaults={
                'name': 'Demo User',
                'first_name': 'Demo',
                'last_name': 'User',
                'phone': '9000000000',
                'address': 'Brooklyn, NY',
            },
        )
        if created:
            user.set_password('demo1234')
            user.save()

        login(request, user)
        refresh = RefreshToken.for_user(user)
        return Response({
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': serialize_user_payload(user),
        })


class ForgotPasswordAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').strip()
        if not email:
            return Response(
                {'detail': 'Please enter your account email.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if User.objects.filter(email__iexact=email).exists():
            send_mail(
                subject='rentIT Password Reset',
                message='Use this link to reset your rentIT password.',
                from_email='noreply@rentit.in',
                recipient_list=[email],
                fail_silently=True,
            )

        return Response({'message': f'Password reset instructions sent to {email}.'})


def _serialize_chat_msg(msg, viewer_id):
    return {
        'message_id': msg.message_id,
        'sender_id': msg.sender_id,
        'sender_name': msg.sender.name,
        'recipient_id': msg.recipient_id,
        'recipient_name': msg.recipient.name,
        'device_slug': msg.device.slug if msg.device else '',
        'device_title': msg.device.title if msg.device else '',
        'body': msg.body,
        'proposed_daily_rate': float(msg.proposed_daily_rate) if msg.proposed_daily_rate is not None else None,
        'offer_status': msg.offer_status,
        'accepted_order_id': msg.accepted_order_id,
        'is_mine': msg.sender_id == viewer_id,
        'is_read': msg.is_read,
        'created_at': msg.created_at.isoformat(),
    }


class ChatThreadsAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        msgs = (
            ChatMessage.objects.filter(Q(sender=request.user) | Q(recipient=request.user))
            .select_related('sender', 'recipient', 'device')
            .order_by('created_at', 'message_id')
        )

        threads_map = {}
        for m in msgs:
            other = m.recipient if m.sender_id == request.user.user_id else m.sender
            dev_key = m.device.slug if m.device else 'general'
            key = f"{other.user_id}:{dev_key}"
            is_owner_side = bool(m.device and m.device.owner_id == request.user.user_id)
            if key not in threads_map:
                threads_map[key] = {
                    'thread_id': key,
                    'peer_id': other.user_id,
                    'peer_name': other.name,
                    'peer_email': other.email,
                    'device_slug': m.device.slug if m.device else '',
                    'device_title': m.device.title if m.device else 'General inquiry',
                    'perspective': 'owner' if is_owner_side else 'renter',
                    'counterpart_role': 'Renter / Buyer' if is_owner_side else 'Owner',
                    'unread_count': 0,
                    'messages': [],
                }
            threads_map[key]['messages'].append(_serialize_chat_msg(m, request.user.user_id))
            if m.recipient_id == request.user.user_id and not m.is_read:
                threads_map[key]['unread_count'] += 1

        threads = list(threads_map.values())
        threads.sort(key=lambda t: t['messages'][-1]['created_at'] if t['messages'] else '', reverse=True)
        return Response({'threads': threads})


class ChatMarkReadAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        peer_id = request.data.get('peer_id')
        device_slug = (request.data.get('device_slug') or '').strip()
        qs = ChatMessage.objects.filter(recipient=request.user, is_read=False)
        if peer_id:
            qs = qs.filter(sender_id=peer_id)
        if device_slug:
            qs = qs.filter(device__slug=device_slug)
        updated = qs.update(is_read=True)
        return Response({'marked_read': updated})


class ChatSendAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        body = (request.data.get('body') or request.data.get('message') or '').strip()
        if not body:
            return Response({'message': 'Enter a message to send.'}, status=status.HTTP_400_BAD_REQUEST)

        device_ref = (request.data.get('device') or request.data.get('device_slug') or '').strip()
        recipient_id = request.data.get('recipient_id')

        device = None
        if device_ref:
            device = Device.objects.exclude(status='DELETED').filter(slug=device_ref).first()
            if not device and device_ref.isdigit():
                device = Device.objects.exclude(status='DELETED').filter(pk=int(device_ref)).first()

        recipient = None
        if recipient_id:
            recipient = get_object_or_404(User, pk=recipient_id)
        elif device is not None:
            recipient = device.owner
        else:
            return Response({'message': 'Specify a recipient or device.'}, status=status.HTTP_400_BAD_REQUEST)

        if recipient.user_id == request.user.user_id:
            return Response({'message': 'You cannot start a chat with yourself on your own listing.'}, status=status.HTTP_400_BAD_REQUEST)

        proposed_raw = request.data.get('proposed_daily_rate')
        proposed_dec = None
        if proposed_raw not in (None, ''):
            try:
                proposed_dec = Decimal(str(proposed_raw)).quantize(Decimal('0.01'))
                if proposed_dec < 1:
                    raise ValueError()
            except (InvalidOperation, ValueError):
                return Response({'message': 'Enter a valid proposed daily rate (₹).'}, status=status.HTTP_400_BAD_REQUEST)

        msg = ChatMessage.objects.create(
            sender=request.user,
            recipient=recipient,
            device=device,
            body=body[:2000],
            proposed_daily_rate=proposed_dec,
            offer_status='PENDING' if proposed_dec is not None else 'NONE',
        )

        Notification.objects.create(
            user=recipient,
            device=device,
            title=f"New message from {request.user.name}" + (f" about {device.title}" if device else ''),
            price_text=f"Offer ₹{int(round(float(proposed_dec))):,}/d" if proposed_dec else 'Chat',
            status='New message',
        )

        return Response(_serialize_chat_msg(msg, request.user.user_id), status=status.HTTP_201_CREATED)


class ChatAcceptOfferAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        message_id = request.data.get('message_id')
        if not message_id:
            return Response({'message': 'message_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        msg = get_object_or_404(
            ChatMessage.objects.select_related('sender', 'recipient', 'device'),
            pk=message_id,
        )
        if msg.proposed_daily_rate is None:
            return Response({'message': 'This message does not contain a price offer.'}, status=status.HTTP_400_BAD_REQUEST)
        if msg.offer_status != 'PENDING':
            return Response({'message': f'This offer is already {msg.offer_status.lower()}.'}, status=status.HTTP_400_BAD_REQUEST)

        is_owner = bool(msg.device and msg.device.owner_id == request.user.user_id)
        if not (is_owner or msg.recipient_id == request.user.user_id) or msg.sender_id == request.user.user_id:
            return Response({'message': 'Only the seller can accept this price offer.'}, status=status.HTTP_403_FORBIDDEN)

        msg.offer_status = 'ACCEPTED'
        msg.save(update_fields=['offer_status'])

        rate_text = f"₹{int(round(float(msg.proposed_daily_rate))):,}/day"
        ChatMessage.objects.create(
            sender=request.user,
            recipient=msg.sender,
            device=msg.device,
            body=f"Accepted your offer of {rate_text}. You can now place your order directly from chat!",
            offer_status='NONE',
        )
        Notification.objects.create(
            user=msg.sender,
            device=msg.device,
            title=f"Offer accepted for {msg.device.title if msg.device else 'your request'}",
            price_text=rate_text,
            status='Offer accepted',
        )
        return Response(_serialize_chat_msg(msg, request.user.user_id), status=status.HTTP_200_OK)


class ChatPlaceOrderAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from datetime import timedelta
        from django.conf import settings
        from django.utils import timezone
        from orders.models import Order

        message_id = request.data.get('message_id')
        if not message_id:
            return Response({'message': 'message_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        msg = get_object_or_404(
            ChatMessage.objects.select_related('sender', 'recipient', 'device'),
            pk=message_id,
        )
        if msg.offer_status != 'ACCEPTED' or msg.proposed_daily_rate is None:
            return Response({'message': 'Only an accepted price offer can be converted to an order.'}, status=status.HTTP_400_BAD_REQUEST)

        device = msg.device
        if not device or device.status != 'ACTIVE':
            return Response({'message': 'This device is no longer available.'}, status=status.HTTP_400_BAD_REQUEST)

        if request.user.user_id not in (msg.sender_id, msg.recipient_id) or request.user.user_id == device.owner_id:
            return Response({'message': 'Only the renter/buyer can place this order.'}, status=status.HTTP_403_FORBIDDEN)

        min_days = int(getattr(settings, 'RENTIT_RENTAL_MIN_DAYS', 15))
        max_days = int(getattr(settings, 'RENTIT_RENTAL_MAX_DAYS', 180))
        try:
            duration_days = int(request.data.get('duration_days') or min_days)
        except (TypeError, ValueError):
            duration_days = min_days
        if duration_days < min_days or duration_days > max_days:
            return Response(
                {'message': f'Rental duration must be between {min_days} and {max_days} days.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        rental_amount = (msg.proposed_daily_rate * Decimal(duration_days)).quantize(Decimal('0.01'))
        security_deposit = Decimal(str(device.security_deposit or 0)).quantize(Decimal('0.01'))
        delivery_fee = Decimal(str(getattr(settings, 'RENTIT_DELIVERY_FEE', 150))).quantize(Decimal('0.01'))
        total_amount = (rental_amount + security_deposit + delivery_fee).quantize(Decimal('0.01'))

        order = Order.objects.create(
            renter=request.user,
            device=device,
            order_type='RENTAL',
            rental_end_date=timezone.localdate() + timedelta(days=duration_days),
            duration_days=duration_days,
            rental_amount=rental_amount,
            security_deposit=security_deposit,
            delivery_fee=delivery_fee,
            total_amount=total_amount,
            status='APPROVED',
            notes=f"Agreed via chat offer #{msg.message_id} at ₹{msg.proposed_daily_rate}/day",
        )

        msg.offer_status = 'CONVERTED'
        msg.accepted_order_id = order.order_id
        msg.save(update_fields=['offer_status', 'accepted_order_id'])

        Notification.objects.create(
            user=device.owner,
            device=device,
            title=f"New agreed-rate order #{order.order_id} for {device.title}",
            price_text=f"₹{int(round(float(total_amount))):,}",
            status='Approved order',
        )

        return Response(
            {
                'order_id': order.order_id,
                'status': order.status,
                'duration_days': duration_days,
                'daily_rate': float(msg.proposed_daily_rate),
                'total_amount': float(total_amount),
                'message': f'Order #{order.order_id} placed at agreed rate ₹{int(round(float(msg.proposed_daily_rate))):,}/day!',
            },
            status=status.HTTP_201_CREATED,
        )
