from decimal import Decimal, InvalidOperation
from django.db.models import ProtectedError, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, BasePermission, IsAdminUser, IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Notification
from accounts.views import is_admin_user, is_superadmin_user
from devices.defaults import DEFAULT_SITE_CONFIG, SEED_DEVICES, seed_default_catalog
from .models import Category, Device, SiteConfiguration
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


def _condition_code_from_label(label):
    text = (label or '').strip().lower()
    if 'like new' in text:
        return 'LIKE_NEW'
    if 'very good' in text:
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
    return {
        'id': device.slug or str(device.device_id),
        'device_id': device.device_id,
        'name': device.title,
        'category': cat_slug,
        'categoryLabel': cat_name.upper(),
        'dailyRate': int(round(float(device.rental_price or 0))),
        'buyPrice': int(round(float(device.sale_price or 0))),
        'condition': device.condition_display or f"{device.get_device_condition_display()} condition",
        'shortSpec': device.description,
        'owner': device.owner_display or device.owner.name,
        'rating': device.owner_rating or '★ 5.0 (1)',
        'location': device.location or device.owner.address or 'India',
        'image': image,
        'gallery': gallery,
        'specs': specs,
        'notes': device.condition_description or '',
        'published': device.status == 'ACTIVE',
    }


def _resolve_device_by_ref(ref):
    ref_str = str(ref).strip()
    device = Device.objects.select_related('category', 'owner').filter(slug=ref_str).first()
    if device:
        return device
    if ref_str.isdigit():
        return get_object_or_404(Device.objects.select_related('category', 'owner'), pk=int(ref_str))
    return get_object_or_404(Device.objects.select_related('category', 'owner'), slug=ref_str)


def _apply_product_payload(device, data, creating=False):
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
    except (InvalidOperation, TypeError, ValueError):
        return 'Invalid daily rate or purchase price.'

    if daily_rate < 1 or buy_price < 0:
        return 'Daily rental rate must be at least ₹1 and purchase price cannot be negative.'

    condition_text = (data.get('condition') or 'Very good condition').strip()
    image = (data.get('image') or '').strip() or CATEGORY_FALLBACK_IMAGES.get(cat_slug, './assets/hero-gear.png')
    raw_gallery = data.get('gallery')
    gallery = [str(g).strip() for g in raw_gallery if str(g).strip()] if isinstance(raw_gallery, list) else [image]
    if not gallery:
        gallery = [image]

    raw_specs = data.get('specs')
    specs = [
        [str(pair[0]).strip(), str(pair[1]).strip()]
        for pair in (raw_specs if isinstance(raw_specs, list) else [])
        if isinstance(pair, list) and len(pair) >= 2 and str(pair[0]).strip() and str(pair[1]).strip()
    ]

    published = data.get('published', True) is not False

    device.slug = slug
    device.title = name
    device.category = category
    device.rental_price = daily_rate
    device.sale_price = buy_price
    device.device_condition = _condition_code_from_label(condition_text)
    device.condition_display = condition_text
    device.description = (data.get('shortSpec') or '').strip() or cat_name.upper()
    device.owner_display = (data.get('owner') or '').strip() or 'RentIT Verified'
    device.owner_rating = (data.get('rating') or '').strip() or '★ 5.0 (1)'
    device.location = (data.get('location') or '').strip() or 'India'
    device.image_url = image
    device.gallery = gallery
    device.specs = specs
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
        if price == '1000-2500':
            devices = devices.filter(rental_price__gte=1000, rental_price__lte=2500)
        elif price == '2500-3500':
            devices = devices.filter(rental_price__gt=2500, rental_price__lte=3500)
        elif price == '3500-plus':
            devices = devices.filter(rental_price__gt=3500)

        sort = (request.query_params.get('sort') or 'featured').strip()
        sort_map = {
            'price-asc': ('rental_price', 'device_id'),
            'price-desc': ('-rental_price', 'device_id'),
            'name-asc': ('title', 'device_id'),
        }
        devices = devices.order_by(*sort_map.get(sort, ('device_id',)))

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
        device.delete()
        return Response({'message': 'Device deleted successfully'}, status=status.HTTP_200_OK)


class ProductListCreateAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        include_hidden = request.query_params.get('includeHidden') == 'true' and is_admin_user(request.user)
        qs = Device.objects.select_related('category', 'owner').order_by('device_id')
        if not include_hidden:
            qs = qs.filter(status='ACTIVE')
        return Response([_product_to_frontend_dict(d) for d in qs])

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Please sign in to list a device.'}, status=status.HTTP_401_UNAUTHORIZED)

        device = Device(owner=request.user)
        err = _apply_product_payload(device, request.data, creating=True)
        if err:
            return Response({'message': err}, status=status.HTTP_400_BAD_REQUEST)
        if not is_admin_user(request.user):
            device.status = 'ACTIVE'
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

    def put(self, request, ref):
        if not request.user or not request.user.is_authenticated:
            return Response({'message': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        device = _resolve_device_by_ref(ref)
        if not is_admin_user(request.user) and device.owner_id != request.user.user_id:
            return Response({'message': 'Owner or admin permissions required.'}, status=status.HTTP_403_FORBIDDEN)

        err = _apply_product_payload(device, request.data, creating=False)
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

        try:
            device.delete()
        except ProtectedError:
            return Response(
                {'message': 'Cannot delete a device with existing orders. Hide it instead.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({'message': 'Device deleted.'})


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
            try:
                dev.delete()
            except ProtectedError:
                dev.status = 'HIDDEN'
                dev.save(update_fields=['status'])

        seed_default_catalog()
        SiteConfiguration.objects.update_or_create(
            key='default',
            defaults={'config': DEFAULT_SITE_CONFIG},
        )
        return Response({'message': 'Storefront restored to defaults.'})
