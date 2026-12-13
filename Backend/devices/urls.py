from django.urls import path
from .views import (
    AdminResetAPIView,
    CategoryListCreateAPIView,
    DeviceDetailAPIView,
    DeviceListCreateAPIView,
    ProductDetailAPIView,
    ProductListCreateAPIView,
    SiteConfigAPIView,
)

urlpatterns = [
    path('categories/', CategoryListCreateAPIView.as_view(), name='category-list-create'),
    path('devices/', DeviceListCreateAPIView.as_view(), name='device-list-create'),
    path('devices/<int:pk>/', DeviceDetailAPIView.as_view(), name='device-detail'),
    path('devices/<slug:pk>/', DeviceDetailAPIView.as_view(), name='device-detail-slug'),
    path('products', ProductListCreateAPIView.as_view(), name='product-list-create'),
    path('products/', ProductListCreateAPIView.as_view(), name='product-list-create-slash'),
    path('products/<str:ref>', ProductDetailAPIView.as_view(), name='product-detail'),
    path('products/<str:ref>/', ProductDetailAPIView.as_view(), name='product-detail-slash'),
    path('site-config', SiteConfigAPIView.as_view(), name='site-config'),
    path('site-config/', SiteConfigAPIView.as_view(), name='site-config-slash'),
    path('admin/reset', AdminResetAPIView.as_view(), name='admin-reset'),
    path('admin/reset/', AdminResetAPIView.as_view(), name='admin-reset-slash'),
]
