from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.parse import unquote, urlparse
import uuid
from PIL import Image, UnidentifiedImageError
from django.conf import settings
from django.db.models import ProtectedError, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, BasePermission, IsAdminUser, IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Notification
from accounts.views import is_admin_user, is_superadmin_user
from devices.defaults import DEFAULT_SITE_CONFIG, SEED_DEVICES, seed_default_catalog
from orders.models import Order
from .models import Bundle, Category, Device, SiteConfiguration
from .pricing import (
    DEFAULT_MAX_DAYS,
    DEFAULT_MIN_DAYS,
    calculate_recommended_pricing,
    calculate_rental_quote,
)
from .serializers import CategorySerializer, DeviceSerializer

CATEGORY_SLUG_TO_NAME = {
    'laptops': 'Laptops',
    'projectors': 'Projectors',
    'cameras': 'Cameras',
    'gaming-consoles': 'Gaming Consoles',
}

CATEGORY_FALLBACK_IMAGES = {
    'laptops': './assets/category-laptops.png',
    'projectors': './assets/product-epson-1080.png',
    'cameras': './assets/category-cameras.png',
    'gaming-consoles': './assets/category-consoles.png',
}

CATEGORY_COMPARE_SCHEMA = {
    'laptops': [
        ('processor', 'Processor'),
        ('ram', 'RAM'),
        ('storage', 'Storage'),
        ('gpu', 'GPU'),
        ('screen_size', 'Screen size'),
    ],
    'projectors': [
        ('resolution', 'Resolution'),
        ('brightness', 'Brightness'),
        ('projection_tech', 'Projection tech'),
        ('connectivity', 'Connectivity'),
        ('throw_portability', 'Throw / portability'),
    ],
    'cameras': [
        ('sensor', 'Sensor'),
        ('megapixels', 'Resolution'),
        ('lens_mount', 'Lens / mount'),
        ('video', 'Video capability'),
        ('accessories', 'Included power / media'),
    ],
    'gaming-consoles': [
        ('play_style', 'Play style'),
        ('storage', 'Storage'),
        ('output', 'Video output'),
        ('controllers', 'Controllers included'),
    ],
}

ACTIVE_ORDER_STATUSES = (
    'PENDING',
    'APPROVED',
    'CONFIRMED',
    'DISPATCHED',
    'ACTIVE',
    'RETURN_REQUESTED',
)

COMMITTED_BOOKING_STATUSES = (
    'PENDING',
    'APPROVED',
    'CONFIRMED',
    'DISPATCHED',
    'ACTIVE',
    'RETURN_REQUESTED',
)

MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_FORMATS = {'JPEG': 'jpg', 'PNG': 'png', 'WEBP': 'webp'}


def _condition_code_from_label(label):
    text = (label or '').strip().lower()
    if 'like' in text:
        return 'LIKE_NEW'
    if 'very' in text:
        return 'VERY_GOOD'
    if 'fair' in text:
        return 'FAIR'
    if 'new' in text:
        return 'NEW'
    return 'GOOD'


def _product_to_frontend_dict(device):
    cat_name = device.category.category_name
    cat_slug = cat_name.strip().lower().replace(' ', '-')
    image = device.image_url or CATEGORY_FALLBACK_IMAGES.get(cat_slug, './assets/hero-gear.png')
    gallery = device.gallery if isinstance(device.gallery, list) and device.gallery else [image]
    specs = device.specs if isinstance(device.specs, list) else []
    spec_details = device.spec_details if isinstance(device.spec_details, dict) else {}

    buy_price = float(device.sale_price or 0)
    orig_price = float(device.original_price or buy_price or 0)
    rec = calculate_recommended_pricing(
        market_value=orig_price or (float(device.rental_price or 100) * 120),
        category_slug=cat_slug,
        condition=device.device_condition,
        age_months=getattr(device, 'age_months', 6),
    )
    quote_15 = calculate_rental_quote(device, 15)
    quote_30 = calculate_rental_quote(device, 30)

    is_committed = Order.objects.filter(
        device=device,
        status__in=COMMITTED_BOOKING_STATUSES,
    ).exists() or Order.objects.filter(
        device=device,
        order_type='SALE',
        status='COMPLETED',
    ).exists()

    return {
        'id': device.slug or str(device.device_id),
        'device_id': device.device_id,
        'name': device.title,
        'category': cat_slug,
        'categoryLabel': cat_name.upper(),
        'dailyRate': int(round(float(device.rental_price or rec['recommended_daily']))),
        'rate15Day': quote_15['rental_charge'],
        'monthlyRate': quote_30['rental_charge'],
        'originalPrice': int(round(orig_price)),
        'buyPrice': int(round(buy_price)),
        'securityDeposit': int(round(float(device.security_deposit or rec['security_deposit']))),
        'ageMonths': int(getattr(device, 'age_months', 6)),
        'condition': device.condition_display or f"{device.get_device_condition_display()} condition",
        'shortSpec': device.description,
        'owner': device.owner_display or device.owner.name,
        'ownerId': device.owner_id,
        'ownerEmail': device.owner.email,
        'rating': device.owner_rating or '★ 5.0 (1)',
        'location': device.location or device.owner.address or 'India',
        'image': image,
        'gallery': gallery,
        'specs': specs,
        'specDetails': spec_details,
        'notes': device.condition_description or '',
        'published': device.status == 'ACTIVE',
        'available': (device.status == 'ACTIVE') and (not is_committed),
        'status': device.status,
    }


def _resolve_device_by_ref(ref):
    ref_str = str(ref).strip()
    device = Device.objects.select_related('category', 'owner').filter(slug=ref_str).exclude(status='DELETED').first()
    if device:
        return device
    if ref_str.isdigit():
        return get_object_or_404(
            Device.objects.select_related('category', 'owner').exclude(status='DELETED'),
            pk=int(ref_str),
        )
    return get_object_or_404(
        Device.objects.select_related('category', 'owner').exclude(status='DELETED'),
        slug=ref_str,
    )


def _delete_device_safely(device):
    """
    Remove a single device listing while preserving its Category and respecting active bookings.
    - Rejects deletion if there are ongoing/pending orders.
    - Soft-deletes (status='DELETED') if historical completed/cancelled orders reference this device.
    - Hard-deletes only the Device row when no orders exist. Never deletes Category.
    """
    if Order.objects.filter(device=device, status__in=ACTIVE_ORDER_STATUSES).exists():
        return False, (
            'Cannot delete this listing because it currently has active rentals or pending booking requests.',
            status.HTTP_409_CONFLICT,
        )

    if Order.objects.filter(device=device).exists():
        device.status = 'DELETED'
        device.save(update_fields=['status'])
        return True, ('Listing removed from marketplace (archived for past order records).', status.HTTP_200_OK)

    try:
        device.delete()
    except ProtectedError:
        device.status = 'DELETED'
        device.save(update_fields=['status'])
    return True, ('Device listing deleted successfully. Category remains intact.', status.HTTP_200_OK)


def _apply_product_payload(device, data, creating=False, require_gallery_min=False):
    name = (data.get('name') or '').strip()
    slug = (data.get('id') or '').strip().lower()
    if not name or not slug:
        return 'Product name and valid URL slug ID are required.'

    if creating and Device.objects.filter(slug=slug).exists():
        return f'A product with ID "{slug}" already exists.'

    cat_slug = (data.get('category') or 'laptops').strip().lower()
    cat_name = CATEGORY_SLUG_TO_NAME.get(cat_slug, 'Laptops')
    category, _ = Category.objects.get_or_create(category_name=cat_name)

    try:
        daily_rate = Decimal(str(data.get('dailyRate', 0)))
        buy_price = Decimal(str(data.get('buyPrice', 0) or 0))
        original_price = Decimal(str(data.get('originalPrice', 0) or buy_price or 0))
        age_months = int(data.get('ageMonths', 6) or 6)
    except (InvalidOperation, TypeError, ValueError):
        return 'Invalid pricing or device age values.'

    if daily_rate < 1 or buy_price < 0 or original_price < 0 or age_months < 0:
        return 'Daily rental rate must be at least ₹1 and prices/age cannot be negative.'

    condition_text = (data.get('condition') or 'Very good condition').strip()
    cond_code = _condition_code_from_label(condition_text)
    market_val = float(original_price or buy_price or (daily_rate * 120))
    pricing_check = calculate_recommended_pricing(
        market_value=market_val,
        category_slug=cat_slug,
        condition=cond_code,
        age_months=age_months,
        proposed_daily_rate=float(daily_rate),
    )
    if pricing_check['is_unreasonable']:
        return pricing_check['warning']

    raw_gallery = data.get('gallery')
    gallery = [str(g).strip() for g in raw_gallery if str(g).strip()] if isinstance(raw_gallery, list) else []

    if require_gallery_min and len(gallery) < 3:
        return 'Upload at least 3 clear product images (front view, back view, and additional angle/details).'

    image = (data.get('image') or '').strip() or (gallery[0] if gallery else CATEGORY_FALLBACK_IMAGES.get(cat_slug, './assets/hero-gear.png'))
    if not gallery:
        gallery = [image]

    raw_specs = data.get('specs')
    specs = [
        [str(pair[0]).strip(), str(pair[1]).strip()]
        for pair in (raw_specs if isinstance(raw_specs, list) else [])
        if isinstance(pair, list) and len(pair) >= 2 and str(pair[0]).strip() and str(pair[1]).strip()
    ]

    raw_spec_details = data.get('specDetails')
    spec_details = {}
    if isinstance(raw_spec_details, dict):
        spec_details = {
            str(k).strip(): str(v).strip()
            for k, v in raw_spec_details.items()
            if str(k).strip() and str(v).strip()
        }
    elif specs:
        for k, v in specs:
            spec_details[k.lower().replace(' ', '_')] = v

    raw_deposit = data.get('securityDeposit')
    try:
        deposit_val = Decimal(str(raw_deposit)) if raw_deposit not in (None, '') else Decimal(str(pricing_check['security_deposit']))
    except (InvalidOperation, TypeError, ValueError):
        deposit_val = Decimal(str(pricing_check['security_deposit']))

    published = data.get('published', True) is not False

    device.slug = slug
    device.title = name
    device.category = category
    device.rental_price = daily_rate
    device.monthly_rate = Decimal(str(pricing_check['recommended_monthly']))
    device.original_price = original_price if original_price > 0 else buy_price
    device.sale_price = buy_price
    device.security_deposit = max(Decimal('0.00'), deposit_val)
    device.age_months = age_months
    device.device_condition = cond_code
    device.condition_display = condition_text
    device.description = (data.get('shortSpec') or '').strip() or cat_name.upper()
    device.owner_display = (data.get('owner') or '').strip() or 'RentIT Verified'
    device.owner_rating = (data.get('rating') or '').strip() or '★ 5.0 (1)'
    device.location = (data.get('location') or '').strip() or 'India'
    device.image_url = image
    device.gallery = gallery
    device.specs = specs
    device.spec_details = spec_details
    device.condition_description = (data.get('notes') or '').strip()
    device.listing_type = 'BOTH'
    device.status = 'ACTIVE' if published else 'HIDDEN'
    return None


def _merge_site_config(raw):
    merged = {}
    incoming = raw if isinstance(raw, dict) else {}
    for key, val in DEFAULT_SITE_CONFIG.items():
        if isinstance(val, dict):
            sub_in = incoming.get(key) if isinstance(incoming.get(key), dict) else {}
            merged[key] = {
                sub_k: (sub_in[sub_k].strip() if isinstance(sub_in.get(sub_k), str) and sub_in[sub_k].strip() else sub_v)
                for sub_k, sub_v in val.items()
            }
        elif isinstance(val, bool):
            merged[key] = bool(incoming.get(key, val))
        else:
            inc_val = incoming.get(key)
            merged[key] = inc_val.strip() if isinstance(inc_val, str) and inc_val.strip() else val
    return merged


class CategoryListCreateAPIView(APIView):

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAdminUser()]
        return [AllowAny()]

    def get(self, request):
        categories = Category.objects.all()
        serializer = CategorySerializer(categories, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = CategorySerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class DeviceListCreateAPIView(APIView):
    permission_classes = [IsAuthenticatedOrReadOnly]

    def get(self, request):
        devices = Device.objects.select_related('category', 'owner').filter(status='ACTIVE')

        cat = (request.query_params.get('cat') or '').strip().lower()
        if cat and cat != 'all':
            cat_name = cat.replace('-', ' ')
            devices = devices.filter(category__category_name__iexact=cat_name)

        q = (request.query_params.get('q') or '').strip()
        if q:
            devices = devices.filter(
                Q(title__icontains=q)
                | Q(description__icontains=q)
                | Q(category__category_name__icontains=q)
            )

        price = (request.query_params.get('price') or '').strip()
        if price == 'low':
            devices = devices.filter(rental_price__lte=250)
        elif price == 'mid':
            devices = devices.filter(rental_price__gt=250, rental_price__lte=500)
        elif price == 'high':
            devices = devices.filter(rental_price__gt=500)

        sort = (request.query_params.get('sort') or 'featured').strip()
        sort_map = {
            'price-asc': ('rental_price', 'device_id'),
            'price-desc': ('-rental_price', 'device_id'),
            'name-asc': ('title', 'device_id'),
        }
        devices = devices.order_by(*sort_map.get(sort, ('-device_id',)))

        serializer = DeviceSerializer(devices, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = DeviceSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(owner=request.user)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class IsOwnerOrAdmin(BasePermission):

    def has_object_permission(self, request, view, obj):
        if is_admin_user(request.user):
            return True
        return obj.owner == request.user


class DeviceDetailAPIView(APIView):

    def get_permissions(self):
        if self.request.method in ['PUT', 'DELETE']:
            return [IsAuthenticated(), IsOwnerOrAdmin()]
        return [AllowAny()]

    def get(self, request, pk):
        device = _resolve_device_by_ref(pk)
        serializer = DeviceSerializer(device)
        return Response(serializer.data)

    def put(self, request, pk):
        device = _resolve_device_by_ref(pk)
        self.check_object_permissions(request, device)
        serializer = DeviceSerializer(device, data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, pk):
        device = _resolve_device_by_ref(pk)
        self.check_object_permissions(request, device)
        ok, (msg, code) = _delete_device_safely(device)
        return Response({'message': msg}, status=code)


class ProductListCreateAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        include_hidden = request.query_params.get('includeHidden') == 'true' and is_admin_user(request.user)
        qs = Device.objects.select_related('category', 'owner').exclude(status='DELETED').order_by('-device_id')
        if not include_hidden:
            qs = qs.filter(status='ACTIVE')
            data = [_product_to_frontend_dict(d) for d in qs]
            return Response([item for item in data if item.get('available', True)])
        return Response([_product_to_frontend_dict(d) for d in qs])

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Please sign in to list a device.'}, status=status.HTTP_401_UNAUTHORIZED)

        device = Device(owner=request.user)
        require_gallery = not is_admin_user(request.user)
        err = _apply_product_payload(
            device,
            request.data,
            creating=True,
            require_gallery_min=require_gallery,
        )
        if err:
            return Response({'message': err}, status=status.HTTP_400_BAD_REQUEST)
        if not is_admin_user(request.user):
            device.status = 'ACTIVE'
            if not (request.data.get('owner') or '').strip():
                device.owner_display = request.user.name
        device.save()
        Notification.objects.create(
            user=request.user,
            device=device,
            title=f"{device.title}: Live listing",
            price_text=f"₹{int(round(float(device.rental_price or 0))):,} / day",
            status='Live listing',
        )
        return Response(_product_to_frontend_dict(device), status=status.HTTP_201_CREATED)


class ProductDetailAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, ref):
        device = _resolve_device_by_ref(ref)
        return Response(_product_to_frontend_dict(device))

    def put(self, request, ref):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        device = _resolve_device_by_ref(ref)
        if not is_admin_user(request.user) and device.owner_id != request.user.user_id:
            return Response({'message': 'Owner or admin permissions required.'}, status=status.HTTP_403_FORBIDDEN)

        err = _apply_product_payload(device, request.data, creating=False, require_gallery_min=False)
        if err:
            return Response({'message': err}, status=status.HTTP_400_BAD_REQUEST)
        device.save()
        return Response(_product_to_frontend_dict(device))

    def delete(self, request, ref):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        device = _resolve_device_by_ref(ref)
        if not is_admin_user(request.user) and device.owner_id != request.user.user_id:
            return Response({'message': 'Owner or admin permissions required.'}, status=status.HTTP_403_FORBIDDEN)

        ok, (msg, code) = _delete_device_safely(device)
        return Response({'message': msg}, status=code)


def _validate_uploaded_images(files):
    validated = []
    for f in files:
        if f.size > MAX_IMAGE_UPLOAD_BYTES:
            return None, f'"{f.name}" exceeds the 5 MB image limit.'
        try:
            f.seek(0)
            with Image.open(f) as img:
                fmt = (img.format or '').upper()
                img.verify()
        except (UnidentifiedImageError, OSError, ValueError):
            return None, f'"{f.name}" is not a valid image file.'

        if fmt not in ALLOWED_IMAGE_FORMATS:
            return None, f'"{f.name}" must be JPG, PNG, or WEBP.'

        f.seek(0)
        validated.append((f, ALLOWED_IMAGE_FORMATS[fmt]))
    return validated, None


def _configure_cloudinary():
    import cloudinary

    raw_url = (getattr(settings, 'CLOUDINARY_URL', '') or '').strip()
    cloud_name = (getattr(settings, 'CLOUDINARY_CLOUD_NAME', '') or '').strip()
    api_key = (getattr(settings, 'CLOUDINARY_API_KEY', '') or '').strip()
    api_secret = (getattr(settings, 'CLOUDINARY_API_SECRET', '') or '').strip()

    if raw_url:
        parsed = urlparse(raw_url)
        cloud_name = parsed.hostname or cloud_name
        api_key = unquote(parsed.username or '') or api_key
        api_secret = unquote(parsed.password or '') or api_secret

    if not (cloud_name and api_key and api_secret):
        raise ValueError('Incomplete Cloudinary credentials.')

    cloudinary.config(
        cloud_name=cloud_name,
        api_key=api_key,
        api_secret=api_secret,
        secure=True,
    )


class DeviceImageUploadAPIView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        files = request.FILES.getlist('images') or ([request.FILES['image']] if 'image' in request.FILES else [])
        if not files:
            return Response(
                {'message': 'Select one or more JPG, PNG, or WEBP product photos to upload.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(files) > 6:
            return Response(
                {'message': 'You can upload up to 6 images at once.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        validated, err_msg = _validate_uploaded_images(files)
        if err_msg:
            return Response({'message': err_msg}, status=status.HTTP_400_BAD_REQUEST)

        saved_urls = []
        if getattr(settings, 'CLOUDINARY_ENABLED', False):
            import cloudinary.uploader

            try:
                _configure_cloudinary()
                folder = getattr(settings, 'CLOUDINARY_UPLOAD_FOLDER', 'rentit/devices')
                for f, _ext in validated:
                    f.seek(0)
                    result = cloudinary.uploader.upload(
                        f,
                        folder=folder,
                        public_id=uuid.uuid4().hex,
                        resource_type='image',
                        overwrite=False,
                        unique_filename=True,
                    )
                    secure_url = (result.get('secure_url') or result.get('url') or '').strip()
                    if not secure_url:
                        raise RuntimeError('Cloudinary did not return an image URL.')
                    saved_urls.append(secure_url)
            except Exception:
                return Response(
                    {'message': 'Failed to upload product photos to cloud storage. Check Cloudinary settings.'},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            return Response({'urls': saved_urls, 'storage': 'cloudinary'}, status=status.HTTP_201_CREATED)

        upload_dir = Path(settings.MEDIA_ROOT) / 'devices'
        upload_dir.mkdir(parents=True, exist_ok=True)
        for f, ext in validated:
            filename = f"{uuid.uuid4().hex}.{ext}"
            dest = upload_dir / filename
            f.seek(0)
            with dest.open('wb+') as out:
                for chunk in f.chunks():
                    out.write(chunk)
            saved_urls.append(f"{settings.MEDIA_URL}devices/{filename}")

        return Response({'urls': saved_urls, 'storage': 'local'}, status=status.HTTP_201_CREATED)


class CompareDevicesAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        raw_ids = (request.query_params.get('ids') or '').strip()
        ids = [x.strip() for x in raw_ids.split(',') if x.strip()][:3]
        if not ids:
            return Response({'category': None, 'schema': [], 'devices': []})

        devices = []
        for ref in ids:
            dev = _resolve_device_by_ref(ref)
            if dev.status != 'ACTIVE':
                return Response(
                    {'message': f'"{dev.title}" is not currently available for comparison.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            devices.append(dev)

        categories = {d.category.category_name.strip().lower().replace(' ', '-') for d in devices}
        if len(categories) > 1:
            return Response(
                {
                    'message': 'Products can only be compared within the same category (e.g., Laptops with Laptops).'
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        cat_slug = next(iter(categories))
        schema = [{'key': k, 'label': lbl} for k, lbl in CATEGORY_COMPARE_SCHEMA.get(cat_slug, [])]
        return Response({
            'category': cat_slug,
            'categoryLabel': devices[0].category.category_name.upper(),
            'schema': schema,
            'devices': [_product_to_frontend_dict(d) for d in devices],
        })


class PricingEstimateAPIView(APIView):
    permission_classes = [AllowAny]
    parser_classes = [JSONParser]

    def post(self, request):
        data = request.data or {}
        try:
            market_val = float(data.get('marketValue') or data.get('originalPrice') or data.get('buyPrice') or 40000)
            age_months = int(data.get('ageMonths') or 6)
            days = int(data.get('days') or DEFAULT_MIN_DAYS)
        except (TypeError, ValueError):
            return Response({'message': 'Invalid pricing parameters.'}, status=status.HTTP_400_BAD_REQUEST)

        if days < DEFAULT_MIN_DAYS or days > DEFAULT_MAX_DAYS:
            return Response(
                {'message': f'Rental duration must be between {DEFAULT_MIN_DAYS} days and {DEFAULT_MAX_DAYS} days (6 months).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cat_slug = (data.get('category') or 'laptops').strip().lower()
        cond = (data.get('condition') or 'Very good condition').strip()
        proposed = data.get('proposedDailyRate')
        proposed_val = float(proposed) if proposed not in (None, '') else None

        rec = calculate_recommended_pricing(
            market_value=market_val,
            category_slug=cat_slug,
            condition=cond,
            age_months=age_months,
            proposed_daily_rate=proposed_val,
        )
        quote = calculate_rental_quote(
            {
                'dailyRate': proposed_val or rec['recommended_daily'],
                'buyPrice': market_val,
                'category': cat_slug,
                'condition': cond,
                'ageMonths': age_months,
                'securityDeposit': rec['security_deposit'],
            },
            days=days,
            handoff=(data.get('handoff') or 'pickup'),
        )
        return Response({'pricing': rec, 'quote': quote})


class BundleListAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            days = max(DEFAULT_MIN_DAYS, min(DEFAULT_MAX_DAYS, int(request.query_params.get('days') or DEFAULT_MIN_DAYS)))
        except (TypeError, ValueError):
            days = DEFAULT_MIN_DAYS

        bundles = Bundle.objects.select_related('category', 'primary_device').prefetch_related('devices').filter(is_active=True)
        payload = []
        for b in bundles:
            dev_list = [_product_to_frontend_dict(d) for d in b.devices.all() if d.status == 'ACTIVE']
            if not dev_list:
                continue
            individual_rental_total = sum(calculate_rental_quote(d, days)['rental_charge'] for d in dev_list)
            accessories = b.accessories if isinstance(b.accessories, list) else []
            acc_total = sum(round(float(acc.get('dailyRate', 0)) * days * 0.75) for acc in accessories)
            raw_total = individual_rental_total + acc_total
            discount_amount = round(raw_total * (b.discount_percent / 100.0))
            final_total = max(0, raw_total - discount_amount)
            deposit_total = sum(d['securityDeposit'] for d in dev_list)
            payload.append({
                'id': b.slug,
                'title': b.title,
                'intendedUse': b.intended_use,
                'description': b.description,
                'category': b.category.category_name.strip().lower().replace(' ', '-'),
                'categoryLabel': b.category.category_name.upper(),
                'discountPercent': b.discount_percent,
                'days': days,
                'devices': dev_list,
                'accessories': accessories,
                'individualTotal': raw_total,
                'discountAmount': discount_amount,
                'bundleTotal': final_total,
                'securityDeposit': deposit_total,
            })
        return Response(payload)


class SiteConfigAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        entry = SiteConfiguration.objects.filter(key='default').first()
        return Response(_merge_site_config(entry.config if entry else {}))

    def put(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        if not is_admin_user(request.user):
            return Response({'message': 'Admin permissions required.'}, status=status.HTTP_403_FORBIDDEN)

        merged = _merge_site_config(request.data)
        SiteConfiguration.objects.update_or_create(key='default', defaults={'config': merged})
        return Response(merged)


class AdminResetAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        if not is_superadmin_user(request.user):
            return Response({'message': 'Superadmin permissions required.'}, status=status.HTTP_403_FORBIDDEN)

        default_slugs = {item['slug'] for item in SEED_DEVICES}
        for dev in Device.objects.exclude(slug__in=default_slugs):
            _delete_device_safely(dev)

        seed_default_catalog()
        SiteConfiguration.objects.update_or_create(
            key='default',
            defaults={'config': DEFAULT_SITE_CONFIG},
        )
        return Response({'message': 'Storefront restored to defaults.'})
