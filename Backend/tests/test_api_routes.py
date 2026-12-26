from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from devices.defaults import seed_default_catalog


class ApiRouteAccessTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.anon = APIClient()
        self.user = User.objects.get(email='demo.user@rentit.in')
        self.authed = APIClient()
        self.authed.force_authenticate(user=self.user)

    def test_public_catalog_and_protected_route_guards(self):
        self.assertEqual(self.anon.get('/api/products/').status_code, 200)
        self.assertEqual(self.anon.get('/api/bundles/?days=15').status_code, 200)
        self.assertIn(self.anon.get('/api/orders/').status_code, (401, 403))
        self.assertIn(self.anon.get('/api/chat/threads').status_code, (401, 403))
        self.assertEqual(self.authed.get('/api/admin/users').status_code, 403)
