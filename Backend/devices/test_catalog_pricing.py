from django.test import TestCase

from devices.defaults import seed_default_catalog
from devices.models import Device
from devices.pricing import calculate_recommended_pricing, calculate_rental_quote


class CatalogAndPricingTests(TestCase):
    def setUp(self):
        seed_default_catalog()

    def test_pricing_bounds_and_duration_tiers(self):
        rec = calculate_recommended_pricing(market_value=60000, category_slug='laptops', condition='LIKE_NEW', age_months=3)
        self.assertGreater(rec['recommended_daily'], 0)
        self.assertLess(rec['recommended_15_day'], 60000)

        dev = Device.objects.get(slug='macbook-air-m3')
        q15 = calculate_rental_quote(dev, 15)
        q45 = calculate_rental_quote(dev, 45)
        self.assertEqual(q15['days'], 15)
        self.assertGreater(q45['rental_charge'], q15['rental_charge'])
