from django.test import TestCase
from rest_framework.test import APIClient

from devices.defaults import seed_default_catalog
from devices.models import Device
from .models import User


class ChatTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.renter = User.objects.get(email='demo.user@rentit.in')
        self.device = Device.objects.get(slug='macbook-air-m3')
        self.owner = self.device.owner
        self.renter_client = APIClient()
        self.renter_client.force_authenticate(user=self.renter)
        self.owner_client = APIClient()
        self.owner_client.force_authenticate(user=self.owner)

    def test_renter_owner_chat_and_price_negotiation_persists(self):
        res = self.renter_client.post(
            '/api/chat/send',
            {
                'device': self.device.slug,
                'body': 'Is the MagSafe charger original? Can you do ₹220/day for 30 days?',
                'proposed_daily_rate': 220,
            },
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()['recipient_id'], self.owner.user_id)

        owner_threads = self.owner_client.get('/api/chat/threads')
        self.assertEqual(owner_threads.status_code, 200)
        threads = owner_threads.json()['threads']
        self.assertEqual(len(threads), 1)
        self.assertEqual(threads[0]['perspective'], 'owner')
        self.assertEqual(threads[0]['counterpart_role'], 'Renter / Buyer')
        self.assertEqual(threads[0]['unread_count'], 1)
        self.assertEqual(threads[0]['messages'][0]['proposed_daily_rate'], 220.0)

        renter_threads = self.renter_client.get('/api/chat/threads')
        self.assertEqual(renter_threads.status_code, 200)
        self.assertEqual(renter_threads.json()['threads'][0]['perspective'], 'renter')
        self.assertEqual(renter_threads.json()['threads'][0]['counterpart_role'], 'Owner')

        reply = self.owner_client.post(
            '/api/chat/send',
            {
                'device': self.device.slug,
                'recipient_id': self.renter.user_id,
                'body': 'Yes, original 35W MagSafe included. Approved!',
            },
            format='json',
        )
        self.assertEqual(reply.status_code, 201)
