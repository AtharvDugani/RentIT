from datetime import date, timedelta
from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from devices.defaults import seed_default_catalog
from devices.models import Device
from payments.models import WalletTransaction
from .models import Order


class RentalWorkflowTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.renter = User.objects.get(email='demo.user@rentit.in')
        self.device = Device.objects.get(slug='epson-home-cinema-1080')
        self.owner = self.device.owner
        self.renter_client = APIClient()
        self.renter_client.force_authenticate(user=self.renter)
        self.owner_client = APIClient()
        self.owner_client.force_authenticate(user=self.owner)

    def test_rental_start_date_is_set_only_on_confirmed_delivery_and_duration_rules(self):
        est_delivery = date.today() + timedelta(days=2)

        # Shorter than 15 days must be rejected
        too_short = self.renter_client.post(
            '/api/orders/',
            {
                'device': self.device.slug,
                'order_type': 'RENTAL',
                'end_date': (est_delivery + timedelta(days=5)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(too_short.status_code, 400)

        # Longer than 180 days (6 months) must be rejected
        too_long = self.renter_client.post(
            '/api/orders/',
            {
                'device': self.device.slug,
                'order_type': 'RENTAL',
                'end_date': (est_delivery + timedelta(days=200)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(too_long.status_code, 400)

        # Valid 20-day rental request starts with start_date=None
        valid_end = (est_delivery + timedelta(days=20)).isoformat()
        create_res = self.renter_client.post(
            '/api/orders/',
            {
                'device': self.device.slug,
                'order_type': 'RENTAL',
                'end_date': valid_end,
                'handoff': 'delivery',
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201)
        order_id = create_res.json()['order_id']
        self.assertIsNone(create_res.json()['start_date'])
        self.assertEqual(create_res.json()['status'], 'PENDING')

        # Owner approves & dispatches -> still no start_date until delivered
        self.assertEqual(self.owner_client.post(f'/api/orders/{order_id}/approve').status_code, 200)
        self.assertEqual(self.owner_client.post(f'/api/orders/{order_id}/dispatch').status_code, 200)
        order = Order.objects.get(pk=order_id)
        self.assertIsNone(order.start_date)

        # Delivery confirmed on specific date -> start_date = delivery date
        actual_delivery = (date.today() + timedelta(days=3)).isoformat()
        deliv_res = self.owner_client.post(
            f'/api/orders/{order_id}/deliver',
            {'deliveryDate': actual_delivery},
            format='json',
        )
        self.assertEqual(deliv_res.status_code, 200)
        self.assertEqual(deliv_res.json()['start_date'], actual_delivery)
        self.assertEqual(deliv_res.json()['status'], 'ACTIVE')

        # Renter requests return -> Owner completes return with partial deduction
        ret_res = self.renter_client.post(
            f'/api/orders/{order_id}/request-return',
            {'reason': 'Finished presentation'},
            format='json',
        )
        self.assertEqual(ret_res.status_code, 200)

        deposit_amt = float(order.security_deposit)
        comp_res = self.owner_client.post(
            f'/api/orders/{order_id}/complete',
            {'deductionAmount': 500, 'notes': 'Missing HDMI bag'},
            format='json',
        )
        self.assertEqual(comp_res.status_code, 200)
        self.renter.refresh_from_db()
        self.assertEqual(float(self.renter.wallet_balance), deposit_amt - 500.0)
        self.assertTrue(WalletTransaction.objects.filter(user=self.renter, tx_type='DEPOSIT_REFUND', status='SUCCESS').exists())
        self.assertTrue(WalletTransaction.objects.filter(user=self.renter, tx_type='DEPOSIT_DEDUCTION', status='SUCCESS').exists())

    def test_duplicate_orders_for_same_device_are_blocked_and_cancel_works(self):
        est_delivery = date.today() + timedelta(days=2)
        end_dt = (est_delivery + timedelta(days=15)).isoformat()

        first = self.renter_client.post(
            '/api/orders/',
            {'device': self.device.slug, 'order_type': 'RENTAL', 'end_date': end_dt},
            format='json',
        )
        self.assertEqual(first.status_code, 201)
        order_id = first.json()['order_id']

        # Same user cannot place a second pending/open order on the same product
        duplicate = self.renter_client.post(
            '/api/orders/',
            {'device': self.device.slug, 'order_type': 'RENTAL', 'end_date': end_dt},
            format='json',
        )
        self.assertEqual(duplicate.status_code, 409)

        # Cancelling the pending order frees the device for a fresh booking
        cancel_res = self.renter_client.post(f'/api/orders/{order_id}/cancel')
        self.assertEqual(cancel_res.status_code, 200)
        self.assertEqual(cancel_res.json()['status'], 'CANCELLED')

        second = self.renter_client.post(
            '/api/orders/',
            {'device': self.device.slug, 'order_type': 'RENTAL', 'end_date': end_dt},
            format='json',
        )
        self.assertEqual(second.status_code, 201)

    def test_two_step_checkout_payment_initiate_fail_and_verified_confirm(self):
        self.renter.wallet_balance = Decimal('1000.00')
        self.renter.save(update_fields=['wallet_balance'])

        est_delivery = date.today() + timedelta(days=2)
        end_dt = (est_delivery + timedelta(days=15)).isoformat()
        payload = {
            'items': [{'id': self.device.slug, 'mode': 'rent'}],
            'endDate': end_dt,
            'handoff': 'delivery',
            'promoCode': 'RENT10',
            'useWallet': True,
            'payment_method': 'UPI',
        }

        # Step 1: Initiate creates PENDING session without debiting wallet or creating Order
        init_res = self.renter_client.post('/api/checkout/initiate', payload, format='json')
        self.assertEqual(init_res.status_code, 201)
        gid = init_res.json()['gateway_order_id']
        self.assertEqual(Order.objects.filter(customer=self.renter).count(), 0)
        self.renter.refresh_from_db()
        self.assertEqual(self.renter.wallet_balance, Decimal('1000.00'))

        # Tampered signature fails cleanly
        tamper = self.renter_client.post(
            '/api/checkout/verify',
            {'gateway_order_id': gid, 'gateway_payment_id': 'pay_1', 'gateway_signature': 'bad_sig'},
            format='json',
        )
        self.assertEqual(tamper.status_code, 400)
        self.assertEqual(Order.objects.filter(customer=self.renter).count(), 0)

        # Fresh initiate + valid confirm debits wallet once and creates Order + Payment + Delivery
        init2 = self.renter_client.post('/api/checkout/initiate', payload, format='json')
        gid2 = init2.json()['gateway_order_id']
        conf = self.renter_client.post(
            '/api/checkout/confirm',
            {'gateway_order_id': gid2, 'payment_method': 'UPI', 'payment_label': 'UPI (demo@okaxis)', 'outcome': 'SUCCESS'},
            format='json',
        )
        self.assertEqual(conf.status_code, 201)
        self.assertEqual(len(conf.json()['order_ids']), 1)
        self.renter.refresh_from_db()
        self.assertEqual(self.renter.wallet_balance, Decimal('0.00'))

        # Replaying verify is idempotent and does NOT create duplicate orders
        replay = self.renter_client.post(
            '/api/checkout/confirm',
            {'gateway_order_id': gid2, 'payment_method': 'UPI', 'outcome': 'SUCCESS'},
            format='json',
        )
        self.assertEqual(replay.status_code, 201)
        self.assertEqual(Order.objects.filter(customer=self.renter).count(), 1)
