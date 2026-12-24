import io
from decimal import Decimal
from unittest.mock import patch
from PIL import Image
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User
from devices.models import Category, Device
from orders.models import Order
from .defaults import DEFAULT_SITE_CONFIG, SEED_DEVICES, SEED_OWNERS, seed_default_catalog
from .pricing import calculate_recommended_pricing, calculate_rental_quote


class DefaultsIntegrityTests(SimpleTestCase):
    def test_default_site_config_contains_required_sections(self):
        for section in ('brand', 'home', 'productsPage', 'loginPage'):
            self.assertIn(section, DEFAULT_SITE_CONFIG)
        self.assertEqual(DEFAULT_SITE_CONFIG['brand']['wordmark'], 'rentIT')

    def test_seed_devices_have_unique_slugs_and_fair_rates(self):
        slugs = [item['slug'] for item in SEED_DEVICES]
        self.assertEqual(len(slugs), len(set(slugs)))
        for item in SEED_DEVICES:
            self.assertGreater(item['rental_price'], 0)
            self.assertGreaterEqual(item['sale_price'], 0)
            quote_15 = calculate_rental_quote(
                {
                    'dailyRate': float(item['rental_price']),
                    'buyPrice': float(item['sale_price']),
                    'category': item['cat_slug'],
                    'condition': item['device_condition'],
                    'ageMonths': item['age_months'],
                },
                15,
            )
            # 15-day rental must remain far below purchase price
            self.assertLess(quote_15['rental_charge'], float(item['sale_price']) * 0.25)

    def test_seed_owners_have_unique_emails(self):
        emails = [owner[0] for owner in SEED_OWNERS]
        self.assertEqual(len(emails), len(set(emails)))


class MarketplaceBackendTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.client = APIClient()
        self.owner = User.objects.get(email='demo.user@rentit.in')
        self.admin = User.objects.get(email='admin@rentit.in')
        self.laptop_cat = Category.objects.get(category_name='Laptops')
        self.client.force_authenticate(user=self.owner)

    def _make_png_file(self, name='angle.png'):
        buf = io.BytesIO()
        img = Image.new('RGB', (64, 64), color=(170, 245, 162))
        img.save(buf, format='PNG')
        buf.seek(0)
        buf.name = name
        return buf

    def test_product_deletion_preserves_category_and_blocks_active_orders(self):
        dev = Device.objects.create(
            slug='custom-test-laptop',
            title='Custom Test Laptop',
            description='Test spec',
            device_condition='VERY_GOOD',
            listing_type='BOTH',
            owner=self.owner,
            category=self.laptop_cat,
            rental_price=Decimal('250.00'),
            sale_price=Decimal('60000.00'),
            original_price=Decimal('75000.00'),
            gallery=['./assets/product-macbook-air.png', './assets/product-thinkpad-x1.png', './assets/product-rog-g14.png'],
            status='ACTIVE',
        )
        cat_count_before = Category.objects.count()

        # Deleting without orders removes only the device, keeping category intact
        res = self.client.delete(f'/api/products/{dev.slug}')
        self.assertEqual(res.status_code, 200)
        self.assertFalse(Device.objects.filter(slug='custom-test-laptop').exists())
        self.assertEqual(Category.objects.count(), cat_count_before)
        self.assertTrue(Category.objects.filter(category_name='Laptops').exists())

        # Device with active booking cannot be deleted
        busy_dev = Device.objects.create(
            slug='busy-laptop',
            title='Busy Laptop',
            description='Test spec',
            device_condition='VERY_GOOD',
            listing_type='BOTH',
            owner=self.owner,
            category=self.laptop_cat,
            rental_price=Decimal('250.00'),
            sale_price=Decimal('60000.00'),
            status='ACTIVE',
        )
        Order.objects.create(
            device=busy_dev,
            customer=self.admin,
            order_type='RENTAL',
            agreed_price=Decimal('3500.00'),
            status='ACTIVE',
        )
        conflict = self.client.delete(f'/api/products/{busy_dev.slug}')
        self.assertEqual(conflict.status_code, 409)
        self.assertTrue(Device.objects.filter(slug='busy-laptop', status='ACTIVE').exists())

    def test_compare_enforces_same_category_only(self):
        same = self.client.get('/api/compare/?ids=macbook-air-m3,thinkpad-x1-carbon-gen12')
        self.assertEqual(same.status_code, 200)
        self.assertEqual(same.json()['category'], 'laptops')
        self.assertTrue(any(s['key'] == 'processor' for s in same.json()['schema']))

        mixed = self.client.get('/api/compare/?ids=macbook-air-m3,epson-home-cinema-1080')
        self.assertEqual(mixed.status_code, 400)
        self.assertIn('same category', mixed.json()['message'].lower())

    def test_image_upload_validation_and_min_images_on_listing(self):
        upload_res = self.client.post(
            '/api/uploads/device-images/',
            {'images': [self._make_png_file('front.png'), self._make_png_file('back.png'), self._make_png_file('side.png')]},
            format='multipart',
        )
        self.assertEqual(upload_res.status_code, 201)
        urls = upload_res.json()['urls']
        self.assertEqual(len(urls), 3)

        # Reject fake non-image file
        bad_buf = io.BytesIO(b'not-an-image')
        bad_buf.name = 'evil.png'
        bad_res = self.client.post('/api/uploads/device-images/', {'images': [bad_buf]}, format='multipart')
        self.assertEqual(bad_res.status_code, 400)

        # Listing with only 1 image must fail for seller
        too_few = self.client.post(
            '/api/products/',
            {
                'id': 'seller-cam-test',
                'name': 'Seller Test Camera',
                'category': 'cameras',
                'originalPrice': 100000,
                'buyPrice': 85000,
                'dailyRate': 220,
                'ageMonths': 6,
                'gallery': [urls[0]],
            },
            format='json',
        )
        self.assertEqual(too_few.status_code, 400)

        # Unreasonably high daily rate must also fail
        unfair = self.client.post(
            '/api/products/',
            {
                'id': 'seller-cam-overpriced',
                'name': 'Overpriced Camera',
                'category': 'cameras',
                'originalPrice': 40000,
                'buyPrice': 35000,
                'dailyRate': 2000,
                'ageMonths': 12,
                'gallery': urls,
            },
            format='json',
        )
        self.assertEqual(unfair.status_code, 400)

        # Valid 3-photo fair-priced listing succeeds
        ok = self.client.post(
            '/api/products/',
            {
                'id': 'seller-cam-valid',
                'name': 'Valid Seller Camera',
                'category': 'cameras',
                'originalPrice': 100000,
                'buyPrice': 85000,
                'dailyRate': 250,
                'ageMonths': 6,
                'gallery': urls,
            },
            format='json',
        )
        self.assertEqual(ok.status_code, 201)
        self.assertEqual(len(ok.json()['gallery']), 3)

    def test_bundles_endpoint_returns_relevant_category_setups(self):
        res = self.client.get('/api/bundles/?days=15')
        self.assertEqual(res.status_code, 200)
        bundles = res.json()
        self.assertGreaterEqual(len(bundles), 4)
        for b in bundles:
            self.assertLess(b['bundleTotal'], b['individualTotal'])
            self.assertGreater(b['discountPercent'], 0)

    @override_settings(
        CLOUDINARY_ENABLED=True,
        CLOUDINARY_URL='cloudinary://key123:secret456@rentit-demo',
        CLOUDINARY_UPLOAD_FOLDER='rentit/devices',
    )
    @patch('cloudinary.uploader.upload')
    def test_cloudinary_image_upload_returns_https_urls_and_prevalidates(self, mock_upload):
        mock_upload.side_effect = [
            {'secure_url': 'https://res.cloudinary.com/rentit-demo/image/upload/v1/rentit/devices/a.png'},
            {'secure_url': 'https://res.cloudinary.com/rentit-demo/image/upload/v1/rentit/devices/b.png'},
            {'secure_url': 'https://res.cloudinary.com/rentit-demo/image/upload/v1/rentit/devices/c.png'},
        ]
        res = self.client.post(
            '/api/uploads/device-images/',
            {'images': [self._make_png_file('front.png'), self._make_png_file('back.png'), self._make_png_file('side.png')]},
            format='multipart',
        )
        self.assertEqual(res.status_code, 201)
        data = res.json()
        self.assertEqual(data['storage'], 'cloudinary')
        self.assertEqual(len(data['urls']), 3)
        self.assertTrue(all(u.startswith('https://res.cloudinary.com/') for u in data['urls']))
        self.assertEqual(mock_upload.call_count, 3)

        # Invalid file in batch must reject before any Cloudinary upload call
        mock_upload.reset_mock()
        bad_buf = io.BytesIO(b'not-an-image')
        bad_buf.name = 'bad.png'
        bad_res = self.client.post(
            '/api/uploads/device-images/',
            {'images': [self._make_png_file('ok.png'), bad_buf]},
            format='multipart',
        )
        self.assertEqual(bad_res.status_code, 400)
        self.assertEqual(mock_upload.call_count, 0)

        # Cloudinary upload error returns clean 502 error
        mock_upload.side_effect = RuntimeError('network error')
        err_res = self.client.post(
            '/api/uploads/device-images/',
            {'images': [self._make_png_file('front.png')]},
            format='multipart',
        )
        self.assertEqual(err_res.status_code, 502)
