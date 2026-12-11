from decimal import Decimal

DEFAULT_SITE_CONFIG = {
    'maintenanceMode': False,
    'maintenanceMessage': 'Scheduled storefront maintenance in progress.',
    'brand': {
        'wordmark': 'rentIT',
        'headerCta': 'Browse rentals',
    },
    'home': {
        'heroBadge': 'TECH RENTALS',
        'heroTitle1': 'Rent the tech',
        'heroTitle2': 'you need.',
        'heroSubtitle': (
            'A laptop for work, a camera for your next shoot, or a PS5 for game night. '
            'Get the gear without buying it outright.'
        ),
        'heroImage': './assets/hero-gear.png',
        'guestNote': 'Browse without an account. Sign in to manage rentals or list a device.',
        'catEyebrow': 'SHOP BY CATEGORY',
        'catTitle': 'Find your next rental.',
        'viewAllLabel': 'View all gear',
        'catTitle0': 'Laptops',
        'catDesc0': 'Portable setups for work and study.',
        'catImg0': './assets/category-laptops.png',
        'catTitle1': 'Projectors',
        'catDesc1': 'Big-screen setups for movies and presentations.',
        'catImg1': './assets/product-epson-1080.png',
        'catTitle2': 'Cameras',
        'catDesc2': 'Gear for photo and video shoots.',
        'catImg2': './assets/category-cameras.png',
        'catTitle3': 'Gaming consoles',
        'catDesc3': 'PS5 and gear for your next game night.',
        'catImg3': './assets/category-consoles.png',
        'howEyebrow': 'HOW IT WORKS',
        'howStep0': 'Choose your gear',
        'howStep1': 'Pick your rental dates',
        'howStep2': 'Use it, then return it',
        'closingTitle': 'What do you need next?',
        'closingSubtitle': 'Find gear for your next project, trip, or game night.',
        'closingCta': 'Browse rentals',
    },
    'productsPage': {
        'eyebrow': 'MARKETPLACE / SEARCH',
        'title': 'Products',
        'subtitle': 'Browse projectors, laptops, cameras, and gaming consoles.',
        'searchPlaceholder': 'Search by device or brand',
    },
    'loginPage': {
        'showcaseEyebrow': 'THE RELAY RENTAL COLLECTION',
        'showcaseTitle': 'Laptops, cameras, and gaming consoles',
        'cardEyebrow': 'YOUR RENTIT ACCOUNT',
        'cardTitle': 'Welcome Back',
        'cardSubtitle': 'Sign in to manage your rentals.',
    },
}

SEED_OWNERS = [
    ('maya.chen@rentit.in', 'Maya Chen', '9000000001', 'Brooklyn, NY'),
    ('jordan.lee@rentit.in', 'Jordan Lee', '9000000002', 'Queens, NY'),
    ('nina.patel@rentit.in', 'Nina Patel', '9000000003', 'Manhattan, NY'),
    ('alex.rivera@rentit.in', 'Alex Rivera', '9000000004', 'Brooklyn, NY'),
    ('taylor.kim@rentit.in', 'Taylor Kim', '9000000005', 'Jersey City, NJ'),
    ('samir.rao@rentit.in', 'Samir Rao', '9000000006', 'Manhattan, NY'),
    ('elena.brooks@rentit.in', 'Elena Brooks', '9000000007', 'Astoria, NY'),
    ('marcus.vance@rentit.in', 'Marcus Vance', '9000000008', 'Brooklyn, NY'),
]

SEED_DEVICES = [
    {
        'slug': 'epson-home-cinema-1080',
        'title': 'Epson Home Cinema 1080',
        'category': 'Projectors',
        'rental_price': Decimal('2380.00'),
        'sale_price': Decimal('36465.00'),
        'device_condition': 'VERY_GOOD',
        'condition_display': 'Very good condition',
        'description': 'Full HD projector',
        'owner_email': 'maya.chen@rentit.in',
        'owner_display': 'Maya Chen',
        'location': 'Brooklyn, NY',
        'owner_rating': '★ 4.9 (24)',
        'image_url': './assets/product-epson-1080.png',
        'gallery': [
            './assets/product-epson-1080.png',
            './assets/product-epson-rear.png',
            './assets/product-epson-accessories.png',
        ],
        'specs': [
            ['Resolution / brightness', '1920 × 1080 / 3,400 lm'],
            ['Inputs', '2 × HDMI'],
        ],
        'condition_description': 'Light wear on the case. Remote and power cable included.',
    },
    {
        'slug': 'benq-th575',
        'title': 'BenQ TH575',
        'category': 'Projectors',
        'rental_price': Decimal('2720.00'),
        'sale_price': Decimal('40715.00'),
        'device_condition': 'LIKE_NEW',
        'condition_display': 'Like new condition',
        'description': 'Full HD · 3,800 lm',
        'owner_email': 'jordan.lee@rentit.in',
        'owner_display': 'Jordan Lee',
        'location': 'Queens, NY',
        'owner_rating': '★ 4.8 (18)',
        'image_url': './assets/product-benq-th575.png',
        'gallery': ['./assets/product-benq-th575.png'],
        'specs': [
            ['Resolution / brightness', '1920 × 1080 / 3,800 lm'],
            ['Inputs', '2 × HDMI, USB-A'],
        ],
        'condition_description': 'Includes original remote, HDMI cable, and padded carry sleeve.',
    },
    {
        'slug': 'anker-nebula-capsule-3',
        'title': 'Anker Nebula Capsule 3',
        'category': 'Projectors',
        'rental_price': Decimal('1870.00'),
        'sale_price': Decimal('29665.00'),
        'device_condition': 'GOOD',
        'condition_display': 'Good condition',
        'description': 'Portable Full HD',
        'owner_email': 'nina.patel@rentit.in',
        'owner_display': 'Nina Patel',
        'location': 'Manhattan, NY',
        'owner_rating': '★ 4.9 (31)',
        'image_url': './assets/product-nebula-capsule.png',
        'gallery': ['./assets/product-nebula-capsule.png'],
        'specs': [
            ['Resolution / brightness', '1920 × 1080 / 200 ANSI lm'],
            ['Battery', 'Up to 2.5 hrs playback'],
        ],
        'condition_description': 'Compact portable projector with USB-C charger and mini tripod.',
    },
    {
        'slug': 'macbook-air-m3',
        'title': 'MacBook Air 13″ (M3)',
        'category': 'Laptops',
        'rental_price': Decimal('2975.00'),
        'sale_price': Decimal('80665.00'),
        'device_condition': 'LIKE_NEW',
        'condition_display': 'Like new condition',
        'description': '13.6″ Display · Everyday work',
        'owner_email': 'alex.rivera@rentit.in',
        'owner_display': 'Alex Rivera',
        'location': 'Brooklyn, NY',
        'owner_rating': '★ 5.0 (14)',
        'image_url': './assets/product-macbook-air.png',
        'gallery': ['./assets/product-macbook-air.png'],
        'specs': [
            ['Display', '13.6″ Liquid Retina'],
            ['Best for', 'Everyday work'],
        ],
        'condition_description': 'Lightweight Mac for everyday work and travel. MagSafe charger included.',
    },
    {
        'slug': 'thinkpad-x1-carbon-gen12',
        'title': 'ThinkPad X1 Carbon Gen 12',
        'category': 'Laptops',
        'rental_price': Decimal('2465.00'),
        'sale_price': Decimal('76415.00'),
        'device_condition': 'VERY_GOOD',
        'condition_display': 'Very good condition',
        'description': '14″ Display · Business',
        'owner_email': 'taylor.kim@rentit.in',
        'owner_display': 'Taylor Kim',
        'location': 'Jersey City, NJ',
        'owner_rating': '★ 4.7 (11)',
        'image_url': './assets/product-thinkpad-x1.png',
        'gallery': ['./assets/product-thinkpad-x1.png'],
        'specs': [
            ['Display', '14″ Anti-glare'],
            ['Best for', 'Business'],
        ],
        'condition_description': 'Business laptop with a compact 14-inch design and USB-C charger.',
    },
    {
        'slug': 'rog-zephyrus-g14',
        'title': 'ROG Zephyrus G14 (2024)',
        'category': 'Laptops',
        'rental_price': Decimal('3570.00'),
        'sale_price': Decimal('106165.00'),
        'device_condition': 'LIKE_NEW',
        'condition_display': 'Like new condition',
        'description': '14″ OLED · Gaming',
        'owner_email': 'samir.rao@rentit.in',
        'owner_display': 'Samir Rao',
        'location': 'Manhattan, NY',
        'owner_rating': '★ 4.9 (22)',
        'image_url': './assets/product-rog-g14.png',
        'gallery': ['./assets/product-rog-g14.png'],
        'specs': [
            ['Display', '14″ 120 Hz OLED'],
            ['Best for', 'Gaming'],
        ],
        'condition_description': 'Compact gaming laptop with dedicated graphics and power brick.',
    },
    {
        'slug': 'sony-a7-iv',
        'title': 'Sony a7 IV',
        'category': 'Cameras',
        'rental_price': Decimal('3825.00'),
        'sale_price': Decimal('161415.00'),
        'device_condition': 'VERY_GOOD',
        'condition_display': 'Very good condition',
        'description': 'Full frame · 33 MP',
        'owner_email': 'maya.chen@rentit.in',
        'owner_display': 'Maya Chen',
        'location': 'Brooklyn, NY',
        'owner_rating': '★ 4.9 (24)',
        'image_url': './assets/product-sony-a7iv.png',
        'gallery': ['./assets/product-sony-a7iv.png'],
        'specs': [
            ['Sensor', 'Full frame'],
            ['Resolution', '33 MP'],
        ],
        'condition_description': 'Hybrid full-frame body for photos and video with 2 batteries.',
    },
    {
        'slug': 'canon-eos-r6-mark-ii',
        'title': 'Canon EOS R6 Mark II',
        'category': 'Cameras',
        'rental_price': Decimal('4080.00'),
        'sale_price': Decimal('165665.00'),
        'device_condition': 'LIKE_NEW',
        'condition_display': 'Like new condition',
        'description': 'Full frame · 24.2 MP',
        'owner_email': 'elena.brooks@rentit.in',
        'owner_display': 'Elena Brooks',
        'location': 'Astoria, NY',
        'owner_rating': '★ 4.9 (19)',
        'image_url': './assets/product-canon-r6.png',
        'gallery': ['./assets/product-canon-r6.png'],
        'specs': [
            ['Sensor', 'Full frame'],
            ['Resolution', '24.2 MP'],
        ],
        'condition_description': 'Full-frame body for fast-moving subjects with RF kit lens.',
    },
    {
        'slug': 'fujifilm-xt5',
        'title': 'Fujifilm X-T5',
        'category': 'Cameras',
        'rental_price': Decimal('2380.00'),
        'sale_price': Decimal('118915.00'),
        'device_condition': 'VERY_GOOD',
        'condition_display': 'Very good condition',
        'description': 'APS-C · 40.2 MP',
        'owner_email': 'nina.patel@rentit.in',
        'owner_display': 'Nina Patel',
        'location': 'Hoboken, NJ',
        'owner_rating': '★ 4.9 (31)',
        'image_url': './assets/product-fujifilm-xt5.png',
        'gallery': ['./assets/product-fujifilm-xt5.png'],
        'specs': [
            ['Sensor', 'APS-C'],
            ['Resolution', '40.2 MP'],
        ],
        'condition_description': 'Compact body focused on still photography with XF lens.',
    },
    {
        'slug': 'playstation-5',
        'title': 'PlayStation 5',
        'category': 'Gaming Consoles',
        'rental_price': Decimal('2040.00'),
        'sale_price': Decimal('35615.00'),
        'device_condition': 'VERY_GOOD',
        'condition_display': 'Very good condition',
        'description': 'TV · 825 GB',
        'owner_email': 'marcus.vance@rentit.in',
        'owner_display': 'Marcus Vance',
        'location': 'Brooklyn, NY',
        'owner_rating': '★ 4.8 (27)',
        'image_url': './assets/product-ps5.png',
        'gallery': ['./assets/product-ps5.png'],
        'specs': [
            ['Play style', 'TV'],
            ['Storage', '825 GB'],
        ],
        'condition_description': 'Disc console with DualSense controller and HDMI 2.1 cable.',
    },
    {
        'slug': 'xbox-series-x',
        'title': 'Xbox Series X',
        'category': 'Gaming Consoles',
        'rental_price': Decimal('1870.00'),
        'sale_price': Decimal('33915.00'),
        'device_condition': 'GOOD',
        'condition_display': 'Good condition',
        'description': 'TV · 1 TB',
        'owner_email': 'jordan.lee@rentit.in',
        'owner_display': 'Jordan Lee',
        'location': 'Manhattan, NY',
        'owner_rating': '★ 4.8 (18)',
        'image_url': './assets/product-xbox-x.png',
        'gallery': ['./assets/product-xbox-x.png'],
        'specs': [
            ['Play style', 'TV'],
            ['Storage', '1 TB'],
        ],
        'condition_description': 'Black 1 TB model with a disc drive and wireless controller.',
    },
    {
        'slug': 'nintendo-switch-oled',
        'title': 'Nintendo Switch OLED',
        'category': 'Gaming Consoles',
        'rental_price': Decimal('1530.00'),
        'sale_price': Decimal('23715.00'),
        'device_condition': 'LIKE_NEW',
        'condition_display': 'Like new condition',
        'description': 'Hybrid · 64 GB',
        'owner_email': 'maya.chen@rentit.in',
        'owner_display': 'Maya Chen',
        'location': 'Brooklyn, NY',
        'owner_rating': '★ 4.9 (24)',
        'image_url': './assets/product-switch-oled.png',
        'gallery': ['./assets/product-switch-oled.png'],
        'specs': [
            ['Play style', 'Hybrid'],
            ['Storage', '64 GB'],
        ],
        'condition_description': 'Play handheld, on a tabletop, or on a TV. Dock and case included.',
    },
]


def seed_default_catalog():
    from accounts.models import User
    from devices.models import Category, Device, SiteConfiguration

    demo_user, created = User.objects.get_or_create(
        email='demo.user@rentit.in',
        defaults={
            'name': 'Demo User',
            'phone': '9000000000',
            'address': 'Brooklyn, NY',
            'role': 'CUSTOMER',
        },
    )
    if created:
        demo_user.set_password('demo1234')
        demo_user.save()

    admin_user, admin_created = User.objects.get_or_create(
        email='admin@rentit.in',
        defaults={
            'name': 'RentIT Admin',
            'phone': '9000000099',
            'address': 'Mumbai, IN',
            'role': 'ADMIN',
            'is_staff': True,
        },
    )
    if admin_created:
        admin_user.set_password('admin1234')
        admin_user.save()

    owners = {}
    for email, name, phone, address in SEED_OWNERS:
        owner, owner_created = User.objects.get_or_create(
            email=email,
            defaults={'name': name, 'phone': phone, 'address': address},
        )
        if owner_created:
            owner.set_unusable_password()
            owner.save(update_fields=['password'])
        owners[email] = owner

    categories = {}
    for cat_name in ('Laptops', 'Cameras', 'Gaming Consoles', 'Projectors'):
        cat, _ = Category.objects.get_or_create(category_name=cat_name)
        categories[cat_name] = cat

    created_count = 0
    for item in SEED_DEVICES:
        _, dev_created = Device.objects.update_or_create(
            slug=item['slug'],
            defaults={
                'title': item['title'],
                'description': item['description'],
                'device_condition': item['device_condition'],
                'condition_display': item['condition_display'],
                'condition_description': item['condition_description'],
                'listing_type': 'BOTH',
                'owner': owners[item['owner_email']],
                'owner_display': item['owner_display'],
                'location': item['location'],
                'category': categories[item['category']],
                'rental_price': item['rental_price'],
                'sale_price': item['sale_price'],
                'image_url': item['image_url'],
                'gallery': item['gallery'],
                'specs': item['specs'],
                'owner_rating': item['owner_rating'],
                'status': 'ACTIVE',
            },
        )
        if dev_created:
            created_count += 1

    SiteConfiguration.objects.get_or_create(
        key='default',
        defaults={'config': DEFAULT_SITE_CONFIG},
    )
    return created_count
