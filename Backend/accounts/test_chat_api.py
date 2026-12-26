from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import Conversation, User
from devices.defaults import seed_default_catalog
from devices.models import Device


class UnifiedChatApiTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.renter = User.objects.get(email='demo.user@rentit.in')
        self.device = Device.objects.get(slug='macbook-air-m3')
        self.lister = self.device.owner
        self.renter_client = APIClient()
        self.renter_client.force_authenticate(user=self.renter)
        self.lister_client = APIClient()
        self.lister_client.force_authenticate(user=self.lister)

    def test_conversation_uniqueness_and_notification_mark_read(self):
        r1 = self.renter_client.post('/api/chat/start', {'device': self.device.slug}, format='json')
        r2 = self.renter_client.post('/api/chat/start', {'device': self.device.slug}, format='json')
        self.assertEqual(r1.status_code, 201)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.json()['conversation_id'], r2.json()['conversation_id'])
        self.assertEqual(Conversation.objects.filter(renter=self.renter, lister=self.lister, device=self.device).count(), 1)

        send = self.renter_client.post(
            '/api/chat/send',
            {'conversation_id': r1.json()['conversation_id'], 'body': 'Interested in pickup'},
            format='json',
        )
        self.assertEqual(send.status_code, 201)

        read_res = self.lister_client.post('/api/account/notifications/read', {}, format='json')
        self.assertEqual(read_res.status_code, 200)
        self.assertEqual(self.lister_client.get('/api/account/activity').json()['unread_notifications'], 0)
