from django.urls import path
from .views import (
    AdminMeAPIView,
    AdminUserRoleAPIView,
    AdminUsersAPIView,
    AuthLoginAPIView,
    AuthLogoutAPIView,
    DemoLoginAPIView,
    ForgotPasswordAPIView,
    MeAPIView,
    UserRegistrationAPIView,
)

urlpatterns = [
    path('register', UserRegistrationAPIView.as_view(), name='register-no-slash'),
    path('register/', UserRegistrationAPIView.as_view(), name='register'),
    path('auth/register', UserRegistrationAPIView.as_view(), name='auth-register'),
    path('me/', MeAPIView.as_view(), name='account-me'),
    path('auth/login', AuthLoginAPIView.as_view(), name='auth-login'),
    path('auth/login/', AuthLoginAPIView.as_view(), name='auth-login-slash'),
    path('auth/logout', AuthLogoutAPIView.as_view(), name='auth-logout'),
    path('auth/logout/', AuthLogoutAPIView.as_view(), name='auth-logout-slash'),
    path('auth/me', MeAPIView.as_view(), name='auth-me'),
    path('admin/me', AdminMeAPIView.as_view(), name='admin-me'),
    path('admin/me/', AdminMeAPIView.as_view(), name='admin-me-slash'),
    path('admin/users', AdminUsersAPIView.as_view(), name='admin-users'),
    path('admin/users/', AdminUsersAPIView.as_view(), name='admin-users-slash'),
    path('admin/users/<int:user_id>/role', AdminUserRoleAPIView.as_view(), name='admin-user-role'),
    path('admin/users/<int:user_id>/role/', AdminUserRoleAPIView.as_view(), name='admin-user-role-slash'),
    path('demo-login/', DemoLoginAPIView.as_view(), name='demo-login'),
    path('forgot-password/', ForgotPasswordAPIView.as_view(), name='forgot-password'),
]
