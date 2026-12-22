from django.urls import path
from .views import CartCheckoutAPIView, OrderListCreateAPIView

urlpatterns = [
    path('orders/', OrderListCreateAPIView.as_view(), name='order-list-create'),
    path('orders', OrderListCreateAPIView.as_view(), name='order-list-create-no-slash'),
    path('checkout', CartCheckoutAPIView.as_view(), name='cart-checkout'),
    path('checkout/', CartCheckoutAPIView.as_view(), name='cart-checkout-slash'),
]
