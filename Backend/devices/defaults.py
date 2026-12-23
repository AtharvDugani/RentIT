from decimal import Decimal
from .pricing import calculate_recommended_pricing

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
        'howStep1': 'Set return date from delivery',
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
    ('maya.chen@rentit.in', 'Maya Chen', '9000000001', 'Bengaluru, IN'),
    ('jordan.lee@rentit.in', 'Jordan Lee', '9000000002', 'Mumbai, IN'),
    ('nina.patel@rentit.in', 'Nina Patel', '9000000003', 'Delhi, IN'),
    ('alex.rivera@rentit.in', 'Alex Rivera', '9000000004', 'Pune, IN'),
    ('taylor.kim@rentit.in', 'Taylor Kim', '9000000005', 'Hyderabad, IN'),
    ('samir.rao@rentit.in', 'Samir Rao', '9000000006', 'Chennai, IN'),
    ('elena.brooks@rentit.in', 'Elena Brooks', '9000000007', 'Bengaluru, IN'),
    ('marcus.vance@rentit.in', 'Marcus Vance', '9000000008', 'Mumbai, IN'),
]


def _seed_device_entry(
    slug,
    title,
    category,
    cat_slug,
    original_price,
    sale_price,
    device_condition,
    condition_display,
    age_months,
    description,
    owner_email,
    owner_display,
    location,
    owner_rating,
    image_url,
    gallery,
    spec_details,
    specs,
    condition_description,
):
    pricing = calculate_recommended_pricing(
        market_value=original_price,
        category_slug=cat_slug,
        condition=device_condition,
        age_months=age_months,
    )
    return {
        'slug': slug,
        'title': title,
        'category': category,
        'cat_slug': cat_slug,
        'original_price': Decimal(str(original_price)),
        'sale_price': Decimal(str(sale_price)),
        'rental_price': Decimal(str(pricing['recommended_daily'])),
        'monthly_rate': Decimal(str(pricing['recommended_monthly'])),
        'security_deposit': Decimal(str(pricing['security_deposit'])),
        'age_months': age_months,
        'device_condition': device_condition,
        'condition_display': condition_display,
        'description': description,
        'owner_email': owner_email,
        'owner_display': owner_display,
        'location': location,
        'owner_rating': owner_rating,
        'image_url': image_url,
        'gallery': gallery,
        'spec_details': spec_details,
        'specs': specs,
        'condition_description': condition_description,
    }


SEED_DEVICES = [
    _seed_device_entry(
        slug='epson-home-cinema-1080',
        title='Epson Home Cinema 1080',
        category='Projectors',
        cat_slug='projectors',
        original_price=48000,
        sale_price=36465,
        device_condition='VERY_GOOD',
        condition_display='Very good condition',
        age_months=12,
        description='Full HD 3LCD projector · 3,400 lm',
        owner_email='maya.chen@rentit.in',
        owner_display='Maya Chen',
        location='Bengaluru, IN',
        owner_rating='★ 4.9 (24)',
        image_url='./assets/product-epson-1080.png',
        gallery=[
            './assets/product-epson-1080.png',
            './assets/product-epson-rear.png',
            './assets/product-epson-accessories.png',
        ],
        spec_details={
            'resolution': '1920 × 1080 (Full HD)',
            'brightness': '3,400 lumens',
            'projection_tech': '3-chip 3LCD',
            'connectivity': '2 × HDMI, USB-A, Audio Out',
            'throw_portability': 'Standard throw · 2.8 kg',
        },
        specs=[
            ['Resolution', '1920 × 1080 (Full HD)'],
            ['Brightness', '3,400 lumens'],
            ['Projection tech', '3-chip 3LCD'],
            ['Connectivity', '2 × HDMI, USB-A, Audio Out'],
        ],
        condition_description='Light wear on the case. Remote, HDMI cable, and power cord included.',
    ),
    _seed_device_entry(
        slug='benq-th575',
        title='BenQ TH575',
        category='Projectors',
        cat_slug='projectors',
        original_price=52000,
        sale_price=40715,
        device_condition='LIKE_NEW',
        condition_display='Like new condition',
        age_months=8,
        description='Full HD DLP projector · 3,800 lm',
        owner_email='jordan.lee@rentit.in',
        owner_display='Jordan Lee',
        location='Mumbai, IN',
        owner_rating='★ 4.8 (18)',
        image_url='./assets/product-benq-th575.png',
        gallery=['./assets/product-benq-th575.png'],
        spec_details={
            'resolution': '1920 × 1080 (Full HD)',
            'brightness': '3,800 lumens',
            'projection_tech': 'DLP Low-Latency (16ms)',
            'connectivity': '2 × HDMI, USB-A, RS-232',
            'throw_portability': 'Short-medium throw · 2.5 kg',
        },
        specs=[
            ['Resolution', '1920 × 1080 (Full HD)'],
            ['Brightness', '3,800 lumens'],
            ['Projection tech', 'DLP Low-Latency (16ms)'],
            ['Connectivity', '2 × HDMI, USB-A, RS-232'],
        ],
        condition_description='Includes original remote, HDMI cable, and padded carry sleeve.',
    ),
    _seed_device_entry(
        slug='anker-nebula-capsule-3',
        title='Anker Nebula Capsule 3',
        category='Projectors',
        cat_slug='projectors',
        original_price=38000,
        sale_price=29665,
        device_condition='GOOD',
        condition_display='Good condition',
        age_months=14,
        description='Portable Full HD Google TV projector',
        owner_email='nina.patel@rentit.in',
        owner_display='Nina Patel',
        location='Delhi, IN',
        owner_rating='★ 4.9 (31)',
        image_url='./assets/product-nebula-capsule.png',
        gallery=['./assets/product-nebula-capsule.png'],
        spec_details={
            'resolution': '1920 × 1080 (Full HD)',
            'brightness': '200 ANSI lumens',
            'projection_tech': 'Laser / DLP Portable',
            'connectivity': 'HDMI, USB-C, Wi-Fi, Bluetooth',
            'throw_portability': 'Ultra-portable · 2.5 hr battery',
        },
        specs=[
            ['Resolution', '1920 × 1080 (Full HD)'],
            ['Brightness', '200 ANSI lumens'],
            ['Projection tech', 'Laser / DLP Portable'],
            ['Connectivity', 'HDMI, USB-C, Wi-Fi, Bluetooth'],
        ],
        condition_description='Compact portable projector with USB-C charger and mini tripod.',
    ),
    _seed_device_entry(
        slug='macbook-air-m3',
        title='MacBook Air 13″ (M3)',
        category='Laptops',
        cat_slug='laptops',
        original_price=99900,
        sale_price=80665,
        device_condition='LIKE_NEW',
        condition_display='Like new condition',
        age_months=7,
        description='13.6″ Liquid Retina · 16 GB RAM',
        owner_email='alex.rivera@rentit.in',
        owner_display='Alex Rivera',
        location='Pune, IN',
        owner_rating='★ 5.0 (14)',
        image_url='./assets/product-macbook-air.png',
        gallery=['./assets/product-macbook-air.png'],
        spec_details={
            'processor': 'Apple M3 (8-core CPU)',
            'ram': '16 GB Unified',
            'storage': '512 GB SSD',
            'gpu': '10-core Apple GPU',
            'screen_size': '13.6″ Liquid Retina (60 Hz)',
        },
        specs=[
            ['Processor', 'Apple M3 (8-core CPU)'],
            ['RAM', '16 GB Unified'],
            ['Storage', '512 GB SSD'],
            ['GPU', '10-core Apple GPU'],
            ['Screen size', '13.6″ Liquid Retina (60 Hz)'],
        ],
        condition_description='Lightweight Mac for study, dev work, and travel. MagSafe charger included.',
    ),
    _seed_device_entry(
        slug='thinkpad-x1-carbon-gen12',
        title='ThinkPad X1 Carbon Gen 12',
        category='Laptops',
        cat_slug='laptops',
        original_price=112000,
        sale_price=76415,
        device_condition='VERY_GOOD',
        condition_display='Very good condition',
        age_months=11,
        description='14″ Anti-glare · Core Ultra 7 · 16 GB',
        owner_email='taylor.kim@rentit.in',
        owner_display='Taylor Kim',
        location='Hyderabad, IN',
        owner_rating='★ 4.7 (11)',
        image_url='./assets/product-thinkpad-x1.png',
        gallery=['./assets/product-thinkpad-x1.png'],
        spec_details={
            'processor': 'Intel Core Ultra 7 155U',
            'ram': '16 GB LPDDR5x',
            'storage': '512 GB NVMe SSD',
            'gpu': 'Intel Graphics (Integrated)',
            'screen_size': '14.0″ WUXGA Anti-glare',
        },
        specs=[
            ['Processor', 'Intel Core Ultra 7 155U'],
            ['RAM', '16 GB LPDDR5x'],
            ['Storage', '512 GB NVMe SSD'],
            ['GPU', 'Intel Graphics (Integrated)'],
            ['Screen size', '14.0″ WUXGA Anti-glare'],
        ],
        condition_description='Business ultrabook with 65W USB-C charger and Thunderbolt 4 ports.',
    ),
    _seed_device_entry(
        slug='rog-zephyrus-g14',
        title='ROG Zephyrus G14 (2024)',
        category='Laptops',
        cat_slug='laptops',
        original_price=145000,
        sale_price=106165,
        device_condition='LIKE_NEW',
        condition_display='Like new condition',
        age_months=6,
        description='14″ 120 Hz OLED · RTX 4060 · 16 GB',
        owner_email='samir.rao@rentit.in',
        owner_display='Samir Rao',
        location='Chennai, IN',
        owner_rating='★ 4.9 (22)',
        image_url='./assets/product-rog-g14.png',
        gallery=['./assets/product-rog-g14.png'],
        spec_details={
            'processor': 'AMD Ryzen 9 8945HS',
            'ram': '16 GB LPDDR5X',
            'storage': '1 TB PCIe 4.0 SSD',
            'gpu': 'NVIDIA GeForce RTX 4060 8GB',
            'screen_size': '14.0″ 3K 120 Hz OLED',
        },
        specs=[
            ['Processor', 'AMD Ryzen 9 8945HS'],
            ['RAM', '16 GB LPDDR5X'],
            ['Storage', '1 TB PCIe 4.0 SSD'],
            ['GPU', 'NVIDIA GeForce RTX 4060 8GB'],
            ['Screen size', '14.0″ 3K 120 Hz OLED'],
        ],
        condition_description='Creator and gaming laptop with dedicated RTX GPU and 180W power brick.',
    ),
    _seed_device_entry(
        slug='sony-a7-iv',
        title='Sony a7 IV',
        category='Cameras',
        cat_slug='cameras',
        original_price=215000,
        sale_price=161415,
        device_condition='VERY_GOOD',
        condition_display='Very good condition',
        age_months=12,
        description='Full frame · 33 MP · 4K 60p',
        owner_email='maya.chen@rentit.in',
        owner_display='Maya Chen',
        location='Bengaluru, IN',
        owner_rating='★ 4.9 (24)',
        image_url='./assets/product-sony-a7iv.png',
        gallery=['./assets/product-sony-a7iv.png'],
        spec_details={
            'sensor': '35mm Full-frame Exmor R CMOS',
            'megapixels': '33.0 MP',
            'lens_mount': 'Sony E-mount (28-70mm kit)',
            'video': '4K 60p 10-bit 4:2:2',
            'accessories': '2 × NP-FZ100 batteries, 64GB SD',
        },
        specs=[
            ['Sensor', '35mm Full-frame Exmor R CMOS'],
            ['Resolution', '33.0 MP'],
            ['Lens / mount', 'Sony E-mount (28-70mm kit)'],
            ['Video', '4K 60p 10-bit 4:2:2'],
        ],
        condition_description='Hybrid full-frame body for photos and video with 2 batteries.',
    ),
    _seed_device_entry(
        slug='canon-eos-r6-mark-ii',
        title='Canon EOS R6 Mark II',
        category='Cameras',
        cat_slug='cameras',
        original_price=210000,
        sale_price=165665,
        device_condition='LIKE_NEW',
        condition_display='Like new condition',
        age_months=8,
        description='Full frame · 24.2 MP · 40 fps',
        owner_email='elena.brooks@rentit.in',
        owner_display='Elena Brooks',
        location='Bengaluru, IN',
        owner_rating='★ 4.9 (19)',
        image_url='./assets/product-canon-r6.png',
        gallery=['./assets/product-canon-r6.png'],
        spec_details={
            'sensor': '35mm Full-frame CMOS',
            'megapixels': '24.2 MP',
            'lens_mount': 'Canon RF (24-105mm f/4-7.1)',
            'video': '4K 60p Oversampled',
            'accessories': '2 × LP-E6NH batteries, charger',
        },
        specs=[
            ['Sensor', '35mm Full-frame CMOS'],
            ['Resolution', '24.2 MP'],
            ['Lens / mount', 'Canon RF (24-105mm f/4-7.1)'],
            ['Video', '4K 60p Oversampled'],
        ],
        condition_description='Full-frame body for fast-moving subjects with RF kit lens.',
    ),
    _seed_device_entry(
        slug='fujifilm-xt5',
        title='Fujifilm X-T5',
        category='Cameras',
        cat_slug='cameras',
        original_price=155000,
        sale_price=118915,
        device_condition='VERY_GOOD',
        condition_display='Very good condition',
        age_months=10,
        description='APS-C · 40.2 MP · Film sims',
        owner_email='nina.patel@rentit.in',
        owner_display='Nina Patel',
        location='Delhi, IN',
        owner_rating='★ 4.9 (31)',
        image_url='./assets/product-fujifilm-xt5.png',
        gallery=['./assets/product-fujifilm-xt5.png'],
        spec_details={
            'sensor': 'APS-C X-Trans CMOS 5 HR',
            'megapixels': '40.2 MP',
            'lens_mount': 'Fujifilm X (18-55mm f/2.8-4)',
            'video': '6.2K 30p / 4K 60p',
            'accessories': '2 × NP-W235 batteries, strap',
        },
        specs=[
            ['Sensor', 'APS-C X-Trans CMOS 5 HR'],
            ['Resolution', '40.2 MP'],
            ['Lens / mount', 'Fujifilm X (18-55mm f/2.8-4)'],
            ['Video', '6.2K 30p / 4K 60p'],
        ],
        condition_description='Compact body focused on still photography with XF lens.',
    ),
    _seed_device_entry(
        slug='playstation-5',
        title='PlayStation 5',
        category='Gaming Consoles',
        cat_slug='gaming-consoles',
        original_price=49990,
        sale_price=35615,
        device_condition='VERY_GOOD',
        condition_display='Very good condition',
        age_months=14,
        description='TV Console · 825 GB SSD · 4K 120 Hz',
        owner_email='marcus.vance@rentit.in',
        owner_display='Marcus Vance',
        location='Mumbai, IN',
        owner_rating='★ 4.8 (27)',
        image_url='./assets/product-ps5.png',
        gallery=['./assets/product-ps5.png'],
        spec_details={
            'play_style': 'Home TV Console (Disc)',
            'storage': '825 GB Custom NVMe SSD',
            'output': 'Up to 4K 120 Hz HDR',
            'controllers': '1 × DualSense Wireless Controller',
        },
        specs=[
            ['Play style', 'Home TV Console (Disc)'],
            ['Storage', '825 GB Custom NVMe SSD'],
            ['Output', 'Up to 4K 120 Hz HDR'],
            ['Controllers', '1 × DualSense Wireless Controller'],
        ],
        condition_description='Disc console with DualSense controller and HDMI 2.1 cable.',
    ),
    _seed_device_entry(
        slug='xbox-series-x',
        title='Xbox Series X',
        category='Gaming Consoles',
        cat_slug='gaming-consoles',
        original_price=49990,
        sale_price=33915,
        device_condition='GOOD',
        condition_display='Good condition',
        age_months=16,
        description='TV Console · 1 TB SSD · 4K 120 Hz',
        owner_email='jordan.lee@rentit.in',
        owner_display='Jordan Lee',
        location='Mumbai, IN',
        owner_rating='★ 4.8 (18)',
        image_url='./assets/product-xbox-x.png',
        gallery=['./assets/product-xbox-x.png'],
        spec_details={
            'play_style': 'Home TV Console (Disc)',
            'storage': '1 TB Custom NVMe SSD',
            'output': 'Up to 4K 120 Hz Dolby Vision',
            'controllers': '1 × Xbox Wireless Controller',
        },
        specs=[
            ['Play style', 'Home TV Console (Disc)'],
            ['Storage', '1 TB Custom NVMe SSD'],
            ['Output', 'Up to 4K 120 Hz Dolby Vision'],
            ['Controllers', '1 × Xbox Wireless Controller'],
        ],
        condition_description='Black 1 TB model with a disc drive and wireless controller.',
    ),
    _seed_device_entry(
        slug='nintendo-switch-oled',
        title='Nintendo Switch OLED',
        category='Gaming Consoles',
        cat_slug='gaming-consoles',
        original_price=31999,
        sale_price=23715,
        device_condition='LIKE_NEW',
        condition_display='Like new condition',
        age_months=8,
        description='Hybrid Handheld/TV · 64 GB · 7″ OLED',
        owner_email='maya.chen@rentit.in',
        owner_display='Maya Chen',
        location='Bengaluru, IN',
        owner_rating='★ 4.9 (24)',
        image_url='./assets/product-switch-oled.png',
        gallery=['./assets/product-switch-oled.png'],
        spec_details={
            'play_style': 'Hybrid Handheld / Docked TV',
            'storage': '64 GB Internal (+ microSD slot)',
            'output': '7″ OLED 720p / 1080p Docked',
            'controllers': '2 × Joy-Con + Grip',
        },
        specs=[
            ['Play style', 'Hybrid Handheld / Docked TV'],
            ['Storage', '64 GB Internal (+ microSD slot)'],
            ['Output', '7″ OLED 720p / 1080p Docked'],
            ['Controllers', '2 × Joy-Con + Grip'],
        ],
        condition_description='Play handheld, on a tabletop, or on a TV. Dock and case included.',
    ),
]

SEED_BUNDLES = [
    {
        'slug': 'student-study-setup',
        'title': 'Student Study & Dev Setup',
        'intended_use': 'Student setup',
        'description': 'MacBook Air 13″ (M3) paired with essential ergonomic and connectivity accessories for semesters, projects, and coding.',
        'category': 'Laptops',
        'primary_device_slug': 'macbook-air-m3',
        'device_slugs': ['macbook-air-m3'],
        'accessories': [
            {'name': '7-in-1 USB-C HDMI Hub', 'dailyRate': 15},
            {'name': 'Foldable Aluminum Laptop Stand', 'dailyRate': 12},
            {'name': 'Padded 14″ Travel Sleeve', 'dailyRate': 8},
        ],
        'discount_percent': 15,
    },
    {
        'slug': 'gaming-console-party-setup',
        'title': 'Gaming Night Console Setup',
        'intended_use': 'Gaming setup',
        'description': 'PlayStation 5 with an extra DualSense controller, charging dock, and high-speed storage expansion for multiplayer sessions.',
        'category': 'Gaming Consoles',
        'primary_device_slug': 'playstation-5',
        'device_slugs': ['playstation-5'],
        'accessories': [
            {'name': 'Extra DualSense Wireless Controller', 'dailyRate': 20},
            {'name': 'Dual Controller Charging Station', 'dailyRate': 10},
            {'name': 'Wireless Gaming Headset', 'dailyRate': 18},
        ],
        'discount_percent': 18,
    },
    {
        'slug': 'photography-shoot-setup',
        'title': 'Photography & Video Shoot Setup',
        'intended_use': 'Photography setup',
        'description': 'Sony a7 IV full-frame kit bundled with a carbon tripod, dual-slot fast charger, and 128 GB V90 SD cards.',
        'category': 'Cameras',
        'primary_device_slug': 'sony-a7-iv',
        'device_slugs': ['sony-a7-iv'],
        'accessories': [
            {'name': 'Compact Fluid-Head Tripod', 'dailyRate': 25},
            {'name': '128 GB UHS-II V90 SD Card Pair', 'dailyRate': 18},
            {'name': 'Weatherproof Camera Sling Bag', 'dailyRate': 14},
        ],
        'discount_percent': 15,
    },
    {
        'slug': 'presentation-cinema-setup',
        'title': 'Presentation & Cinema Setup',
        'intended_use': 'Presentation setup',
        'description': 'Epson Home Cinema 1080 Full HD projector paired with a portable 100″ screen, tripod mount, and wireless presenter.',
        'category': 'Projectors',
        'primary_device_slug': 'epson-home-cinema-1080',
        'device_slugs': ['epson-home-cinema-1080'],
        'accessories': [
            {'name': '100″ Foldable Projector Screen', 'dailyRate': 22},
            {'name': 'Height-Adjustable Projector Tripod', 'dailyRate': 15},
            {'name': 'Wireless Presentation Clicker + 5m HDMI', 'dailyRate': 10},
        ],
        'discount_percent': 20,
    },
]


def seed_default_catalog():
    from accounts.models import User
    from devices.models import Bundle, Category, Device, SiteConfiguration

    demo_user, created = User.objects.get_or_create(
        email='demo.user@rentit.in',
        defaults={
            'name': 'Demo User',
            'phone': '9000000000',
            'address': 'Bengaluru, IN',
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

    # Grant Django admin model permissions for RentIT apps to ADMIN user
    from django.contrib.auth.models import Permission
    rentit_perms = Permission.objects.filter(
        content_type__app_label__in=['accounts', 'devices', 'orders', 'payments', 'delivery', 'disputes']
    )
    if rentit_perms.exists():
        admin_user.user_permissions.add(*rentit_perms)

    super_user, super_created = User.objects.get_or_create(
        email='superadmin@rentit.in',
        defaults={
            'name': 'RentIT Superadmin',
            'phone': '9000000100',
            'address': 'Mumbai, IN',
            'role': 'SUPERADMIN',
            'is_staff': True,
            'is_superuser': True,
        },
    )
    if super_created:
        super_user.set_password('superadmin1234')
        super_user.save()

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
    devices_by_slug = {}
    for item in SEED_DEVICES:
        dev, dev_created = Device.objects.update_or_create(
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
                'monthly_rate': item['monthly_rate'],
                'original_price': item['original_price'],
                'sale_price': item['sale_price'],
                'security_deposit': item['security_deposit'],
                'age_months': item['age_months'],
                'image_url': item['image_url'],
                'gallery': item['gallery'],
                'specs': item['specs'],
                'spec_details': item['spec_details'],
                'owner_rating': item['owner_rating'],
                'status': 'ACTIVE',
            },
        )
        devices_by_slug[item['slug']] = dev
        if dev_created:
            created_count += 1

    for b_item in SEED_BUNDLES:
        primary_dev = devices_by_slug.get(b_item['primary_device_slug'])
        bundle, _ = Bundle.objects.update_or_create(
            slug=b_item['slug'],
            defaults={
                'title': b_item['title'],
                'intended_use': b_item['intended_use'],
                'description': b_item['description'],
                'category': categories[b_item['category']],
                'primary_device': primary_dev,
                'accessories': b_item['accessories'],
                'discount_percent': b_item['discount_percent'],
                'is_active': True,
            },
        )
        bundle_devs = [devices_by_slug[s] for s in b_item['device_slugs'] if s in devices_by_slug]
        bundle.devices.set(bundle_devs)

    SiteConfiguration.objects.get_or_create(
        key='default',
        defaults={'config': DEFAULT_SITE_CONFIG},
    )
    return created_count
