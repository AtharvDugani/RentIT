from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from devices.defaults import seed_default_catalog


class WalletValidationTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.user = User.objects.get(email='demo.user@rentit.in')
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_wallet_topup_rejects_out_of_range_amounts(self):
        self.assertEqual(self.client.post('/api/wallet/topup/initiate', {'amount': 10}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/wallet/topup/initiate', {'amount': 500000}, format='json').status_code, 400)
        ok = self.client.post('/api/wallet/topup/initiate', {'amount': 500, 'payment_method': 'UPI'}, format='json')
        self.assertEqual(ok.status_code, 201)
        self.assertIn('gateway_order_id', ok.json())
