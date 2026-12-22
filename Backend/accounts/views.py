from django.contrib.auth import authenticate, login, logout
from django.core.mail import send_mail
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from devices.models import Device
from orders.models import Order
from .models import Notification, User, WishlistItem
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
            date_text = o.start_date.strftime('%d/%m/%Y') if o.start_date else f'Order #{o.order_id}'
            entry = {
                'id': dev_ref,
                'order_id': o.order_id,
                'name': o.device.title,
                'price': f"{_fmt_inr(o.agreed_price)} / day" if o.order_type == 'RENTAL' else _fmt_inr(o.agreed_price),
                'status': o.get_status_display(),
                'date': date_text,
            }
            if o.order_type == 'RENTAL':
                rentals.append(entry)
            else:
                purchases.append(entry)

        listings = [
            {
                'id': d.slug or str(d.device_id),
                'name': d.title,
                'price': f"{_fmt_inr(d.rental_price)} / day",
                'status': 'Live listing' if d.status == 'ACTIVE' else 'Hidden',
                'date': d.location or 'India',
            }
            for d in Device.objects.filter(owner=user).order_by('-device_id')
        ]

        wishlist = [
            {
                'id': w.device.slug or str(w.device.device_id),
                'name': w.device.title,
                'price': f"{_fmt_inr(w.device.rental_price)} / day",
                'status': 'Saved',
                'date': w.created_at.strftime('%d/%m/%Y'),
            }
            for w in WishlistItem.objects.filter(user=user).select_related('device')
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
            'listings': listings,
            'wishlist': wishlist,
            'notifications': notifications,
        })


class WishlistAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        ref = str(request.data.get('device') or '').strip()
        if not ref:
            return Response({'message': 'Device is required.'}, status=status.HTTP_400_BAD_REQUEST)

        device = Device.objects.filter(slug=ref).first()
        if not device and ref.isdigit():
            device = Device.objects.filter(pk=int(ref)).first()
        if not device:
            return Response({'message': 'Device not found.'}, status=status.HTTP_404_NOT_FOUND)

        item, created = WishlistItem.objects.get_or_create(user=request.user, device=device)
        if created:
            Notification.objects.create(
                user=request.user,
                device=device,
                title=f"{device.title}: Saved",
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
