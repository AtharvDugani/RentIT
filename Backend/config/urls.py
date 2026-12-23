from django.conf import settings
from django.contrib import admin
from django.urls import path, include, re_path
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.generic import TemplateView
from django.views.static import serve
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)


def page_view(template_name):
    return ensure_csrf_cookie(TemplateView.as_view(template_name=template_name))


urlpatterns = [
    path('', page_view('index.html'), name='home'),
    path('index.html', page_view('index.html'), name='index-html'),
    path('login.html', page_view('login.html'), name='login-html'),
    path('register.html', page_view('register.html'), name='register-html'),
    path('products.html', page_view('products.html'), name='products-html'),
    path('device.html', page_view('device.html'), name='device-html'),
    path('account.html', page_view('account.html'), name='account-html'),
    path('list-device.html', page_view('list-device.html'), name='list-device-html'),
    path('help.html', page_view('help.html'), name='help-html'),
    path('offers.html', page_view('offers.html'), name='offers-html'),
    path('compare.html', page_view('compare.html'), name='compare-html'),
    path('cart.html', page_view('cart.html'), name='cart-html'),
    path('admin.html', page_view('admin.html'), name='admin-html'),
    re_path(r'^assets/(?P<path>.*)$', serve, {'document_root': settings.BASE_DIR / 'static' / 'assets'}),
    re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
    path('admin/', admin.site.urls),
    path('api/', include('devices.urls')),
    path('api/', include('accounts.urls')),
    path('api/', include('orders.urls')),
    path('api/', include('payments.urls')),
    path('api/', include('disputes.urls')),
    path('api/token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
]
