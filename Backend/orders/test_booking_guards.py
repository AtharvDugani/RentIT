from datetime import date, timedelta
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from devices.defaults import seed_default_catalog
from devices.models import Device


class BookingOwnershipGuardTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.device = Device.objects.get(slug='sony-a7-iv')
        self.owner_client = APIClient()
        self.owner_client.force_authenticate(user=self.device.owner)
        self.renter = User.objects.get(email='demo.user@rentit.in')
        self.renter_client = APIClient()
        self.renter_client.force_authenticate(user=self.renter)

    def test_owner_cannot_book_and_valid_booking_creates_chat(self):
        end_dt = (date.today() + timedelta(days=18)).isoformat()
        self.assertEqual(
            self.owner_client.post('/api/orders/', {'device': self.device.slug, 'order_type': 'RENTAL', 'end_date': end_dt}, format='json').status_code,
            403,
        )
        ok = self.renter_client.post('/api/orders/', {'device': self.device.slug, 'order_type': 'RENTAL', 'end_date': end_dt}, format='json')
        self.assertEqual(ok.status_code, 201)
        threads = self.owner_client.get('/api/chat/threads').json()['threads']
        self.assertTrue(any(t['device_slug'] == self.device.slug for t in threads))
