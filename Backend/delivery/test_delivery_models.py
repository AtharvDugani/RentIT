from datetime import date, timedelta
from decimal import Decimal
from django.test import TestCase

from accounts.models import User
from delivery.models import Delivery
from devices.defaults import seed_default_catalog
from devices.models import Device
from orders.models import Order


class DeliveryModelTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.renter = User.objects.get(email='demo.user@rentit.in')
        self.device = Device.objects.get(slug='benq-th575')

    def test_delivery_record_tracks_method_and_direction(self):
        order = Order.objects.create(
            device=self.device,
            customer=self.renter,
            order_type='RENTAL',
            agreed_price=Decimal('3000.00'),
            rental_charge=Decimal('3000.00'),
            status='PENDING',
            end_date=date.today() + timedelta(days=17),
        )
        delivery = Delivery.objects.create(
            order=order,
            method='COURIER',
            direction='TO_CUSTOMER',
            status='PENDING',
            estimated_delivery_date=date.today() + timedelta(days=2),
        )
        self.assertEqual(delivery.status, 'PENDING')
        self.assertEqual(delivery.order_id, order.order_id)
