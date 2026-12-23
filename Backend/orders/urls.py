from django.urls import path
from .views import (
    CartCheckoutAPIView,
    CheckoutConfirmAPIView,
    CheckoutInitiateAPIView,
    CheckoutVerifyAPIView,
    OrderActionAPIView,
    OrderListCreateAPIView,
)

urlpatterns = [
    path('orders/', OrderListCreateAPIView.as_view(), name='order-list-create'),
    path('orders', OrderListCreateAPIView.as_view(), name='order-list-create-no-slash'),
    path('orders/<int:order_id>/<str:action>', OrderActionAPIView.as_view(), name='order-action'),
    path('orders/<int:order_id>/<str:action>/', OrderActionAPIView.as_view(), name='order-action-slash'),
    path('checkout', CartCheckoutAPIView.as_view(), name='cart-checkout'),
    path('checkout/', CartCheckoutAPIView.as_view(), name='cart-checkout-slash'),
    path('checkout/initiate', CheckoutInitiateAPIView.as_view(), name='checkout-initiate'),
    path('checkout/initiate/', CheckoutInitiateAPIView.as_view(), name='checkout-initiate-slash'),
    path('checkout/confirm', CheckoutConfirmAPIView.as_view(), name='checkout-confirm'),
    path('checkout/confirm/', CheckoutConfirmAPIView.as_view(), name='checkout-confirm-slash'),
    path('checkout/verify', CheckoutVerifyAPIView.as_view(), name='checkout-verify'),
    path('checkout/verify/', CheckoutVerifyAPIView.as_view(), name='checkout-verify-slash'),
]
