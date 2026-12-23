from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from devices.defaults import seed_default_catalog
from .models import WalletTransaction
from .views import _sign_payment


class WalletGatewayTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.user = User.objects.get(email='demo.user@rentit.in')
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_wallet_topup_requires_backend_verification_and_prevents_duplicates(self):
        # Amount below min ₹100 rejected
        bad_amt = self.client.post('/api/wallet/topup/initiate', {'amount': 50, 'payment_method': 'UPI'}, format='json')
        self.assertEqual(bad_amt.status_code, 400)

        # Initiate valid ₹1,500 top-up -> PENDING only, balance stays 0
        init_res = self.client.post('/api/wallet/topup/initiate', {'amount': 1500, 'payment_method': 'UPI'}, format='json')
        self.assertEqual(init_res.status_code, 201)
        order_id = init_res.json()['gateway_order_id']
        self.user.refresh_from_db()
        self.assertEqual(self.user.wallet_balance, Decimal('0.00'))

        # Forged signature must fail verification and NOT credit wallet
        forged_order = self.client.post('/api/wallet/topup/initiate', {'amount': 500, 'payment_method': 'UPI'}, format='json').json()['gateway_order_id']
        forged_res = self.client.post(
            '/api/wallet/topup/verify',
            {
                'gateway_order_id': forged_order,
                'gateway_payment_id': 'pay_fake',
                'gateway_signature': 'bad_signature',
            },
            format='json',
        )
        self.assertEqual(forged_res.status_code, 400)
        self.user.refresh_from_db()
        self.assertEqual(self.user.wallet_balance, Decimal('0.00'))
        self.assertEqual(WalletTransaction.objects.get(gateway_order_id=forged_order).status, 'FAILED')

        # Valid server-signed verification credits wallet once
        valid_sig = _sign_payment(order_id, 'pay_test_123')
        ok_res = self.client.post(
            '/api/wallet/topup/verify',
            {
                'gateway_order_id': order_id,
                'gateway_payment_id': 'pay_test_123',
                'gateway_signature': valid_sig,
            },
            format='json',
        )
        self.assertEqual(ok_res.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.wallet_balance, Decimal('1500.00'))

        # Replaying verification must NOT double-credit
        replay_res = self.client.post(
            '/api/wallet/topup/verify',
            {
                'gateway_order_id': order_id,
                'gateway_payment_id': 'pay_test_123',
                'gateway_signature': valid_sig,
            },
            format='json',
        )
        self.assertEqual(replay_res.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.wallet_balance, Decimal('1500.00'))
