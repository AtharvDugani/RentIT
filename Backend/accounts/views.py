from decimal import Decimal, InvalidOperation
from django.contrib.auth import authenticate, login, logout
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from devices.models import Device
from orders.models import Order
from .models import ChatMessage, Conversation, Notification, User, WishlistItem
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
                'notification_id': n.notification_id,
                'id': (n.device.slug or str(n.device.device_id)) if n.device else '',
                'conversation_id': n.conversation_id,
                'message_id': n.message_id,
                'notification_type': n.notification_type,
                'is_read': n.is_read,
                'name': n.title,
                'price': n.price_text,
                'status': n.status,
                'date': n.created_at.strftime('%d/%m/%Y'),
            }
            for n in Notification.objects.filter(user=user).select_related('device')[:50]
        ]
        unread_notifications = Notification.objects.filter(user=user, is_read=False).count()
        unread_messages = ChatMessage.objects.filter(recipient=user, is_read=False).count()

        return Response({
            'wallet_balance': float(user.wallet_balance),
            'rentals': rentals,
            'orders': purchases,
            'owner_orders': owner_orders,
            'listings': listings,
            'wishlist': wishlist,
            'notifications': notifications,
            'unread_notifications': unread_notifications,
            'unread_messages': unread_messages,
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


def _resolve_device_for_chat(device_ref):
    ref = str(device_ref or '').strip()
    if not ref:
        return None
    dev = Device.objects.select_related('owner', 'category').exclude(status='DELETED').filter(slug=ref).first()
    if not dev and ref.isdigit():
        dev = Device.objects.select_related('owner', 'category').exclude(status='DELETED').filter(pk=int(ref)).first()
    return dev


def get_or_create_conversation(renter, lister, device=None):
    if renter.user_id == lister.user_id:
        raise ValueError('You cannot start a conversation with yourself.')
    with transaction.atomic():
        conv, created = Conversation.objects.get_or_create(
            renter=renter,
            lister=lister,
            device=device,
        )
    return conv, created


def _attach_legacy_messages(user):
    legacy = list(
        ChatMessage.objects.filter(Q(sender=user) | Q(recipient=user), conversation__isnull=True)
        .select_related('sender', 'recipient', 'device', 'device__owner')
        .order_by('created_at', 'message_id')
    )
    for m in legacy:
        if m.device and m.device.owner_id in (m.sender_id, m.recipient_id):
            lister = m.device.owner
            renter = m.recipient if m.sender_id == lister.user_id else m.sender
        else:
            lister = m.recipient
            renter = m.sender
        if renter.user_id == lister.user_id:
            continue
        conv, _ = get_or_create_conversation(renter, lister, m.device)
        updates = {'conversation': conv}
        if m.proposed_daily_rate is not None and m.message_type == 'TEXT':
            updates['message_type'] = 'NEGOTIATION_REQUEST'
            if m.device and m.original_daily_rate is None:
                updates['original_daily_rate'] = m.device.rental_price
        ChatMessage.objects.filter(pk=m.pk).update(**updates)


def _serialize_chat_msg(msg, viewer_id):
    return {
        'message_id': msg.message_id,
        'conversation_id': msg.conversation_id,
        'sender_id': msg.sender_id,
        'sender_name': msg.sender.name,
        'recipient_id': msg.recipient_id,
        'recipient_name': msg.recipient.name,
        'device_slug': msg.device.slug if msg.device else '',
        'device_title': msg.device.title if msg.device else '',
        'message_type': msg.message_type,
        'body': msg.body,
        'original_daily_rate': float(msg.original_daily_rate) if msg.original_daily_rate is not None else None,
        'proposed_daily_rate': float(msg.proposed_daily_rate) if msg.proposed_daily_rate is not None else None,
        'rental_days': msg.rental_days,
        'offer_status': msg.offer_status,
        'responded_by_name': msg.responded_by.name if msg.responded_by else None,
        'responded_at': msg.responded_at.isoformat() if msg.responded_at else None,
        'parent_offer_id': msg.parent_offer_id,
        'accepted_order_id': msg.accepted_order_id,
        'is_mine': msg.sender_id == viewer_id,
        'is_read': msg.is_read,
        'created_at': msg.created_at.isoformat(),
    }


def _serialize_conversation(conv, viewer_id, msgs_list):
    is_lister = conv.lister_id == viewer_id
    other = conv.renter if is_lister else conv.lister
    dev = conv.device
    serialized_msgs = [_serialize_chat_msg(m, viewer_id) for m in msgs_list]
    unread_count = sum(1 for m in msgs_list if m.recipient_id == viewer_id and not m.is_read)

    last_msg = serialized_msgs[-1] if serialized_msgs else None
    accepted_offer = None
    for sm in reversed(serialized_msgs):
        if sm['offer_status'] == 'ACCEPTED' and sm['proposed_daily_rate'] is not None:
            accepted_offer = sm
            break

    is_committed = False
    if dev:
        is_committed = Order.objects.filter(
            device=dev,
            status__in=('PENDING', 'APPROVED', 'CONFIRMED', 'DISPATCHED', 'ACTIVE', 'RETURN_REQUESTED'),
        ).exists() or Order.objects.filter(device=dev, order_type='SALE', status='COMPLETED').exists()

    return {
        'conversation_id': conv.conversation_id,
        'thread_id': f"conv-{conv.conversation_id}",
        'peer_id': other.user_id,
        'peer_name': other.name,
        'peer_email': other.email,
        'peer_location': other.address or 'India',
        'device_slug': dev.slug if dev else '',
        'device_title': dev.title if dev else 'General inquiry',
        'device_image': (dev.image_url or './assets/product-macbook-air.png') if dev else './assets/hero-gear.png',
        'device_daily_rate': float(dev.rental_price) if dev else 0,
        'device_buy_price': float(dev.sale_price) if dev else 0,
        'device_condition': (dev.condition_display or 'Very good condition') if dev else '',
        'device_available': bool(dev and dev.status == 'ACTIVE' and not is_committed),
        'perspective': 'owner' if is_lister else 'renter',
        'counterpart_role': 'Renter / Buyer' if is_lister else 'Owner',
        'unread_count': unread_count,
        'last_message': last_msg['body'] if last_msg else 'Conversation started',
        'last_activity': last_msg['created_at'] if last_msg else conv.updated_at.isoformat(),
        'active_accepted_offer': accepted_offer,
        'messages': serialized_msgs,
    }


def _respond_to_offer(user, message_id, action, counter_price_raw=None, note=''):
    if action not in ('accept', 'reject', 'counteroffer'):
        return None, ('Action must be accept, reject, or counteroffer.', status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        msg = get_object_or_404(
            ChatMessage.objects.select_for_update().select_related('sender', 'recipient', 'device', 'conversation'),
            pk=message_id,
        )
        if msg.proposed_daily_rate is None:
            return None, ('This message does not contain a price offer.', status.HTTP_400_BAD_REQUEST)
        if msg.offer_status != 'PENDING':
            return None, (f'This offer has already been responded to ({msg.offer_status.lower()}).', status.HTTP_409_CONFLICT)
        if msg.recipient_id != user.user_id or msg.sender_id == user.user_id:
            return None, ('Only the recipient of this offer can respond to it.', status.HTTP_403_FORBIDDEN)

        conv = msg.conversation
        if conv is None and msg.device:
            lister = msg.device.owner
            renter = msg.sender if lister.user_id == msg.recipient_id else msg.recipient
            conv, _ = get_or_create_conversation(renter, lister, msg.device)
            msg.conversation = conv

        now = timezone.now()
        rate_int = int(round(float(msg.proposed_daily_rate)))
        rate_text = f"₹{rate_int:,}/day"
        dev_title = msg.device.title if msg.device else 'listing'

        if action == 'accept':
            msg.offer_status = 'ACCEPTED'
            msg.responded_by = user
            msg.responded_at = now
            msg.save(update_fields=['offer_status', 'responded_by', 'responded_at', 'conversation'])

            ev = ChatMessage.objects.create(
                conversation=conv,
                sender=user,
                recipient=msg.sender,
                device=msg.device,
                message_type='OFFER_ACCEPTED',
                body=f"{user.name} accepted the offer of {rate_text} for {dev_title}. Ready to place rental order!",
                original_daily_rate=msg.device.rental_price if msg.device else msg.original_daily_rate,
                proposed_daily_rate=msg.proposed_daily_rate,
                rental_days=msg.rental_days,
                offer_status='NONE',
                parent_offer=msg,
            )
            Notification.objects.create(
                user=msg.sender,
                device=msg.device,
                conversation_id=conv.conversation_id if conv else None,
                message_id=ev.message_id,
                notification_type='OFFER_ACCEPTED',
                title=f"Offer accepted for {dev_title} ({rate_text})",
                price_text=rate_text,
                status='Accepted',
            )
        elif action == 'reject':
            msg.offer_status = 'REJECTED'
            msg.responded_by = user
            msg.responded_at = now
            msg.save(update_fields=['offer_status', 'responded_by', 'responded_at', 'conversation'])

            ev = ChatMessage.objects.create(
                conversation=conv,
                sender=user,
                recipient=msg.sender,
                device=msg.device,
                message_type='OFFER_REJECTED',
                body=f"{user.name} declined the offer of {rate_text}." + (f" Note: {note}" if note else ''),
                original_daily_rate=msg.device.rental_price if msg.device else msg.original_daily_rate,
                proposed_daily_rate=msg.proposed_daily_rate,
                rental_days=msg.rental_days,
                offer_status='NONE',
                parent_offer=msg,
            )
            Notification.objects.create(
                user=msg.sender,
                device=msg.device,
                conversation_id=conv.conversation_id if conv else None,
                message_id=ev.message_id,
                notification_type='OFFER_REJECTED',
                title=f"Offer declined for {dev_title} ({rate_text})",
                price_text=rate_text,
                status='Rejected',
            )
        else:
            try:
                counter_dec = Decimal(str(counter_price_raw)).quantize(Decimal('0.01'))
                if counter_dec < 1:
                    raise ValueError()
            except (InvalidOperation, TypeError, ValueError):
                return None, ('Enter a valid counteroffer price (₹/day).', status.HTTP_400_BAD_REQUEST)

            counter_int = int(round(float(counter_dec)))
            counter_text = f"₹{counter_int:,}/day"
            msg.offer_status = 'COUNTERED'
            msg.responded_by = user
            msg.responded_at = now
            msg.save(update_fields=['offer_status', 'responded_by', 'responded_at', 'conversation'])

            ev = ChatMessage.objects.create(
                conversation=conv,
                sender=user,
                recipient=msg.sender,
                device=msg.device,
                message_type='COUNTEROFFER',
                body=(note.strip() if note and note.strip() else f"Counteroffer: {counter_text} for {dev_title}"),
                original_daily_rate=msg.device.rental_price if msg.device else msg.original_daily_rate,
                proposed_daily_rate=counter_dec,
                rental_days=msg.rental_days,
                offer_status='PENDING',
                parent_offer=msg,
            )
            Notification.objects.create(
                user=msg.sender,
                device=msg.device,
                conversation_id=conv.conversation_id if conv else None,
                message_id=ev.message_id,
                notification_type='COUNTEROFFER',
                title=f"Counteroffer from {user.name} on {dev_title} ({counter_text})",
                price_text=counter_text,
                status='Counteroffer',
            )

        if conv:
            conv.save(update_fields=['updated_at'])

    return {
        'offer': _serialize_chat_msg(msg, user.user_id),
        'event': _serialize_chat_msg(ev, user.user_id),
        'conversation_id': conv.conversation_id if conv else None,
    }, None


class ChatStartAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        dev_ref = request.data.get('device') or request.data.get('device_slug')
        device = _resolve_device_for_chat(dev_ref)
        if not device:
            return Response({'message': 'Listing not found.'}, status=status.HTTP_404_NOT_FOUND)
        if device.owner_id == request.user.user_id:
            return Response(
                {'message': 'You cannot chat or negotiate on your own listing.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        conv, created = get_or_create_conversation(request.user, device.owner, device)
        msgs = list(conv.messages.select_related('sender', 'recipient', 'device', 'responded_by'))
        return Response(
            _serialize_conversation(conv, request.user.user_id, msgs),
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ChatThreadsAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        _attach_legacy_messages(request.user)
        convs = list(
            Conversation.objects.filter(Q(renter=request.user) | Q(lister=request.user))
            .select_related('renter', 'lister', 'device', 'device__owner')
            .prefetch_related('messages', 'messages__sender', 'messages__recipient', 'messages__device', 'messages__responded_by')
        )

        threads = []
        total_unread = 0
        for conv in convs:
            msgs_list = list(conv.messages.all())
            serialized = _serialize_conversation(conv, request.user.user_id, msgs_list)
            total_unread += serialized['unread_count']
            threads.append(serialized)

        threads.sort(key=lambda t: t['last_activity'] or '', reverse=True)
        return Response({'threads': threads, 'total_unread': total_unread})


class ChatMarkReadAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        conv_id = request.data.get('conversation_id')
        peer_id = request.data.get('peer_id')
        device_slug = (request.data.get('device_slug') or '').strip()

        qs = ChatMessage.objects.filter(recipient=request.user, is_read=False)
        notif_qs = Notification.objects.filter(user=request.user, is_read=False)

        if conv_id:
            qs = qs.filter(conversation_id=conv_id)
            notif_qs = notif_qs.filter(conversation_id=conv_id)
        else:
            if peer_id:
                qs = qs.filter(sender_id=peer_id)
            if device_slug:
                qs = qs.filter(device__slug=device_slug)
                notif_qs = notif_qs.filter(device__slug=device_slug)

        updated = qs.update(is_read=True)
        notif_qs.update(is_read=True)
        return Response({'marked_read': updated})


class NotificationMarkReadAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        nid = request.data.get('notification_id')
        qs = Notification.objects.filter(user=request.user, is_read=False)
        if nid:
            qs = qs.filter(notification_id=nid)
        updated = qs.update(is_read=True)
        return Response({'marked_read': updated})


class ChatSendAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        body = (request.data.get('body') or request.data.get('message') or '').strip()
        proposed_raw = request.data.get('proposed_daily_rate')
        if not body and proposed_raw in (None, ''):
            return Response({'message': 'Enter a message or price offer to send.'}, status=status.HTTP_400_BAD_REQUEST)

        conv_id = request.data.get('conversation_id')
        conv = None
        device = None
        recipient = None

        if conv_id:
            conv = get_object_or_404(
                Conversation.objects.select_related('renter', 'lister', 'device'),
                pk=conv_id,
            )
            if request.user.user_id not in (conv.renter_id, conv.lister_id):
                return Response({'message': 'You are not a participant in this conversation.'}, status=status.HTTP_403_FORBIDDEN)
            device = conv.device
            recipient = conv.lister if request.user.user_id == conv.renter_id else conv.renter
        else:
            device_ref = (request.data.get('device') or request.data.get('device_slug') or '').strip()
            recipient_id = request.data.get('recipient_id')
            if device_ref:
                device = _resolve_device_for_chat(device_ref)
            if recipient_id:
                recipient = get_object_or_404(User, pk=recipient_id)
            elif device is not None:
                recipient = device.owner
            else:
                return Response({'message': 'Specify a conversation, recipient, or device.'}, status=status.HTTP_400_BAD_REQUEST)

            if recipient.user_id == request.user.user_id:
                return Response(
                    {'message': 'You cannot start a chat or negotiate on your own listing.'},
                    status=status.HTTP_403_FORBIDDEN,
                )

            lister = device.owner if (device and device.owner_id in (request.user.user_id, recipient.user_id)) else recipient
            renter = recipient if lister.user_id == request.user.user_id else request.user
            conv, _ = get_or_create_conversation(renter, lister, device)

        proposed_dec = None
        if proposed_raw not in (None, ''):
            try:
                proposed_dec = Decimal(str(proposed_raw)).quantize(Decimal('0.01'))
                if proposed_dec < 1:
                    raise ValueError()
            except (InvalidOperation, ValueError):
                return Response({'message': 'Enter a valid proposed daily rate (₹).'}, status=status.HTTP_400_BAD_REQUEST)

        rental_days = None
        raw_days = request.data.get('rental_days')
        if raw_days not in (None, ''):
            try:
                rental_days = max(1, int(raw_days))
            except (TypeError, ValueError):
                rental_days = None

        msg_type = 'NEGOTIATION_REQUEST' if proposed_dec is not None else 'TEXT'
        if not body and proposed_dec is not None:
            body = f"Proposed a daily rental rate of ₹{int(round(float(proposed_dec))):,}/day."

        msg = ChatMessage.objects.create(
            conversation=conv,
            sender=request.user,
            recipient=recipient,
            device=device,
            message_type=msg_type,
            body=body[:2000],
            original_daily_rate=device.rental_price if (device and proposed_dec is not None) else None,
            proposed_daily_rate=proposed_dec,
            rental_days=rental_days or (15 if proposed_dec is not None else None),
            offer_status='PENDING' if proposed_dec is not None else 'NONE',
        )
        conv.save(update_fields=['updated_at'])

        dev_title = device.title if device else 'listing'
        if proposed_dec is not None:
            rate_str = f"₹{int(round(float(proposed_dec))):,}/day"
            Notification.objects.create(
                user=recipient,
                device=device,
                conversation_id=conv.conversation_id,
                message_id=msg.message_id,
                notification_type='NEGOTIATION',
                title=f"Negotiation request from {request.user.name} on {dev_title}",
                price_text=rate_str,
                status='Negotiation',
            )
        else:
            Notification.objects.create(
                user=recipient,
                device=device,
                conversation_id=conv.conversation_id,
                message_id=msg.message_id,
                notification_type='MESSAGE',
                title=f"New message from {request.user.name}" + (f" about {dev_title}" if device else ''),
                price_text='Chat',
                status='New message',
            )

        return Response(_serialize_chat_msg(msg, request.user.user_id), status=status.HTTP_201_CREATED)


class ChatRespondOfferAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        message_id = request.data.get('message_id')
        action = (request.data.get('action') or '').strip().lower()
        counter_price = request.data.get('counter_price') or request.data.get('proposed_daily_rate')
        note = (request.data.get('note') or request.data.get('message') or '').strip()
        if not message_id:
            return Response({'message': 'message_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        res, err = _respond_to_offer(request.user, message_id, action, counter_price_raw=counter_price, note=note)
        if err:
            return Response({'message': err[0]}, status=err[1])
        return Response(res, status=status.HTTP_200_OK)


class ChatAcceptOfferAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        message_id = request.data.get('message_id')
        if not message_id:
            return Response({'message': 'message_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        res, err = _respond_to_offer(request.user, message_id, 'accept')
        if err:
            return Response({'message': err[0]}, status=err[1])
        return Response(res['offer'], status=status.HTTP_200_OK)


class ChatPlaceOrderAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from datetime import date, timedelta
        from django.conf import settings
        from delivery.models import Delivery
        from orders.views import COMMITTED_DEVICE_STATUSES, _check_device_bookable

        message_id = request.data.get('message_id')
        if not message_id:
            return Response({'message': 'message_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        min_days = int(getattr(settings, 'RENTIT_RENTAL_MIN_DAYS', 15))
        max_days = int(getattr(settings, 'RENTIT_RENTAL_MAX_DAYS', 180))

        with transaction.atomic():
            msg = get_object_or_404(
                ChatMessage.objects.select_for_update().select_related('sender', 'recipient', 'device', 'conversation'),
                pk=message_id,
            )
            if msg.offer_status != 'ACCEPTED' or msg.proposed_daily_rate is None:
                return Response({'message': 'Only an accepted price offer can be converted to an order.'}, status=status.HTTP_400_BAD_REQUEST)

            device = Device.objects.select_for_update().filter(pk=msg.device_id).first() if msg.device_id else None
            if not device or device.status != 'ACTIVE':
                return Response({'message': 'This device is no longer available.'}, status=status.HTTP_400_BAD_REQUEST)

            if request.user.user_id not in (msg.sender_id, msg.recipient_id) or request.user.user_id == device.owner_id:
                return Response({'message': 'Only the renter can place this order.'}, status=status.HTTP_403_FORBIDDEN)

            book_err = _check_device_bookable(device, request.user)
            if book_err:
                return Response({'message': book_err}, status=status.HTTP_409_CONFLICT)

            try:
                duration_days = int(request.data.get('duration_days') or msg.rental_days or min_days)
            except (TypeError, ValueError):
                duration_days = min_days
            if duration_days < min_days or duration_days > max_days:
                return Response(
                    {'message': f'Rental duration must be between {min_days} and {max_days} days.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            est_delivery = date.today() + timedelta(days=2)
            end_dt = est_delivery + timedelta(days=duration_days)
            rental_amount = (msg.proposed_daily_rate * Decimal(duration_days)).quantize(Decimal('0.01'))
            security_deposit = Decimal(str(device.security_deposit or 0)).quantize(Decimal('0.01'))
            delivery_fee = Decimal(str(getattr(settings, 'RENTIT_DELIVERY_FEE', 150))).quantize(Decimal('0.01'))
            total_amount = (rental_amount + security_deposit + delivery_fee).quantize(Decimal('0.01'))

            if Order.objects.filter(device=device, status__in=COMMITTED_DEVICE_STATUSES).exists():
                return Response(
                    {'message': f'"{device.title}" is currently booked or pending approval.'},
                    status=status.HTTP_409_CONFLICT,
                )

            order = Order.objects.create(
                customer=request.user,
                device=device,
                order_type='RENTAL',
                agreed_price=rental_amount,
                rental_charge=rental_amount,
                security_deposit=security_deposit,
                delivery_fee=delivery_fee,
                handoff_method='COURIER',
                status='APPROVED',
                start_date=None,
                end_date=end_dt,
                requested_end_date=end_dt,
                rental_days=duration_days,
                proposed_price=rental_amount,
                negotiation_note=f"Agreed via chat offer #{msg.message_id} at ₹{msg.proposed_daily_rate}/day",
            )
            Delivery.objects.create(
                order=order,
                method='COURIER',
                direction='TO_CUSTOMER',
                status='PENDING',
                estimated_delivery_date=est_delivery,
            )

            msg.offer_status = 'CONVERTED'
            msg.accepted_order_id = order.order_id
            msg.save(update_fields=['offer_status', 'accepted_order_id'])

            conv = msg.conversation
            if conv is None:
                conv, _ = get_or_create_conversation(request.user, device.owner, device)

            rate_text = f"₹{int(round(float(msg.proposed_daily_rate))):,}/day"
            ev = ChatMessage.objects.create(
                conversation=conv,
                sender=request.user,
                recipient=device.owner,
                device=device,
                message_type='RENTAL_EVENT',
                body=f"Placed {duration_days}-day rental order #{order.order_id} at agreed rate {rate_text} (total ₹{int(round(float(total_amount))):,}, delivery starts rental).",
                original_daily_rate=device.rental_price,
                proposed_daily_rate=msg.proposed_daily_rate,
                rental_days=duration_days,
                accepted_order_id=order.order_id,
            )
            conv.save(update_fields=['updated_at'])

            Notification.objects.create(
                user=device.owner,
                device=device,
                conversation_id=conv.conversation_id,
                message_id=ev.message_id,
                notification_type='RENTAL_EVENT',
                title=f"Agreed-rate order #{order.order_id} placed for {device.title}",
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
                'conversation_id': conv.conversation_id,
                'message': f'Order #{order.order_id} placed at agreed rate {rate_text}!',
            },
            status=status.HTTP_201_CREATED,
        )
