from django.urls import path
from .views import (
    WalletGatewayConfirmAPIView,
    WalletOverviewAPIView,
    WalletTopupInitiateAPIView,
    WalletTopupVerifyAPIView,
    WalletWebhookAPIView,
)

urlpatterns = [
    path('wallet', WalletOverviewAPIView.as_view(), name='wallet-overview'),
    path('wallet/', WalletOverviewAPIView.as_view(), name='wallet-overview-slash'),
    path('wallet/topup/initiate', WalletTopupInitiateAPIView.as_view(), name='wallet-topup-initiate'),
    path('wallet/topup/initiate/', WalletTopupInitiateAPIView.as_view(), name='wallet-topup-initiate-slash'),
    path('wallet/topup/confirm', WalletGatewayConfirmAPIView.as_view(), name='wallet-topup-confirm'),
    path('wallet/topup/confirm/', WalletGatewayConfirmAPIView.as_view(), name='wallet-topup-confirm-slash'),
    path('wallet/topup/verify', WalletTopupVerifyAPIView.as_view(), name='wallet-topup-verify'),
    path('wallet/topup/verify/', WalletTopupVerifyAPIView.as_view(), name='wallet-topup-verify-slash'),
    path('wallet/topup/webhook', WalletWebhookAPIView.as_view(), name='wallet-topup-webhook'),
    path('wallet/topup/webhook/', WalletWebhookAPIView.as_view(), name='wallet-topup-webhook-slash'),
]
