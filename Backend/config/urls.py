"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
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
    path('products.html', page_view('products.html'), name='products-html'),
    path('device.html', page_view('device.html'), name='device-html'),
    path('admin.html', page_view('admin.html'), name='admin-html'),
    re_path(r'^assets/(?P<path>.*)$', serve, {'document_root': settings.BASE_DIR / 'static' / 'assets'}),
    path('admin/', admin.site.urls),
    path('api/', include('devices.urls')),
    path('api/', include('accounts.urls')),
    path('api/', include('orders.urls')),
    path('api/token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
]
