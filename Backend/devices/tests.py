from django.test import SimpleTestCase

from .defaults import DEFAULT_SITE_CONFIG, SEED_DEVICES, SEED_OWNERS


class DefaultsIntegrityTests(SimpleTestCase):
    def test_default_site_config_contains_required_sections(self):
        for section in ('brand', 'home', 'productsPage', 'loginPage'):
            self.assertIn(section, DEFAULT_SITE_CONFIG)
        self.assertEqual(DEFAULT_SITE_CONFIG['brand']['wordmark'], 'rentIT')

    def test_seed_devices_have_unique_slugs_and_positive_rates(self):
        slugs = [item['slug'] for item in SEED_DEVICES]
        self.assertEqual(len(slugs), len(set(slugs)))
        for item in SEED_DEVICES:
            self.assertGreater(item['rental_price_per_day'], 0)
            self.assertGreaterEqual(item['sale_price'], 0)

    def test_seed_owners_have_unique_emails(self):
        emails = [owner[0] for owner in SEED_OWNERS]
        self.assertEqual(len(emails), len(set(emails)))
