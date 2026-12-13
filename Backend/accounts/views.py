from django.contrib.auth import authenticate, login, logout
from django.core.mail import send_mail
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User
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
        'email': user.email,
        'role': frontend_role(user),
    }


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


class DemoLoginAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        user, created = User.objects.get_or_create(
            email='demo.user@rentit.in',
            defaults={
                'name': 'Demo User',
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
