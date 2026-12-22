from decimal import Decimal
from django.conf import settings


DEFAULT_MIN_DAYS = getattr(settings, 'RENTIT_RENTAL_MIN_DAYS', 15)
DEFAULT_MAX_DAYS = getattr(settings, 'RENTIT_RENTAL_MAX_DAYS', 180)
DEFAULT_DELIVERY_FEE = Decimal(str(getattr(settings, 'RENTIT_DELIVERY_FEE', 150)))

CATEGORY_PRICING_PROFILES = {
    'laptops': {
        'label': 'Laptops',
        'useful_life_months': 48,
        'annual_depreciation_rate': 0.18,
        'monthly_yield_rate': 0.075,
        'deposit_rate': 0.15,
        'max_price_multiplier': 1.50,
        'warning_multiplier': 1.25,
        'max_rental_to_value_ratio': 0.60,
        'max_15d_to_value_ratio': 0.25,
    },
    'projectors': {
        'label': 'Projectors',
        'useful_life_months': 48,
        'annual_depreciation_rate': 0.16,
        'monthly_yield_rate': 0.075,
        'deposit_rate': 0.15,
        'max_price_multiplier': 1.50,
        'warning_multiplier': 1.25,
        'max_rental_to_value_ratio': 0.60,
        'max_15d_to_value_ratio': 0.25,
    },
    'cameras': {
        'label': 'Cameras',
        'useful_life_months': 60,
        'annual_depreciation_rate': 0.14,
        'monthly_yield_rate': 0.080,
        'deposit_rate': 0.18,
        'max_price_multiplier': 1.50,
        'warning_multiplier': 1.25,
        'max_rental_to_value_ratio': 0.60,
        'max_15d_to_value_ratio': 0.25,
    },
    'gaming-consoles': {
        'label': 'Gaming Consoles',
        'useful_life_months': 60,
        'annual_depreciation_rate': 0.15,
        'monthly_yield_rate': 0.085,
        'deposit_rate': 0.15,
        'max_price_multiplier': 1.50,
        'warning_multiplier': 1.25,
        'max_rental_to_value_ratio': 0.60,
        'max_15d_to_value_ratio': 0.25,
    },
}

CONDITION_FACTORS = {
    'NEW': 1.00,
    'LIKE_NEW': 0.94,
    'VERY_GOOD': 0.86,
    'GOOD': 0.78,
    'FAIR': 0.68,
}


def round_to_nearest(value, step=10):
    val = float(value or 0)
    if val <= 0:
        return 0
    return int(round(val / step) * step)


def get_category_profile(category_slug):
    slug = (category_slug or 'laptops').strip().lower().replace(' ', '-')
    return CATEGORY_PRICING_PROFILES.get(slug, CATEGORY_PRICING_PROFILES['laptops'])


def normalize_condition_code(condition):
    text = (condition or '').strip().upper().replace(' ', '_')
    if text in CONDITION_FACTORS:
        return text
    lower = (condition or '').strip().lower()
    if 'like' in lower:
        return 'LIKE_NEW'
    if 'very' in lower:
        return 'VERY_GOOD'
    if 'fair' in lower:
        return 'FAIR'
    if 'new' in lower:
        return 'NEW'
    return 'GOOD'


def compute_duration_multiplier(days):
    """
    Non-linear duration multiplier relative to a 30-day monthly base.
    Ensures 15-day and multi-month rentals scale fairly instead of linearly multiplying a steep daily rate.
    """
    d = max(DEFAULT_MIN_DAYS, min(DEFAULT_MAX_DAYS, int(days)))
    if d <= 30:
        # 15 days = 0.58x month; 30 days = 1.00x month
        return 0.58 + ((d - 15) / 15.0) * 0.42
    if d <= 90:
        # Slight volume discount up to 3 months (8% discount on days beyond 30)
        return (d / 30.0) * 0.92
    # Long-term 3-6 months (18% discount vs monthly base)
    return (d / 30.0) * 0.82


def calculate_recommended_pricing(
    market_value,
    category_slug='laptops',
    condition='VERY_GOOD',
    age_months=12,
    proposed_daily_rate=None,
):
    profile = get_category_profile(category_slug)
    cond_code = normalize_condition_code(condition)
    cond_factor = CONDITION_FACTORS.get(cond_code, 0.86)

    raw_val = max(1000.0, float(market_value or 0))
    safe_age = max(0, min(profile['useful_life_months'], int(age_months or 0)))

    # Depreciation factor bounded at minimum 35% residual value
    depreciation_factor = max(
        0.35,
        1.0 - (safe_age / 12.0) * profile['annual_depreciation_rate'],
    )
    estimated_current_value = max(
        1000,
        round_to_nearest(raw_val * depreciation_factor * cond_factor, 50),
    )

    # Monthly base return = percentage of current depreciated value
    monthly_rec = max(
        600,
        round_to_nearest(estimated_current_value * profile['monthly_yield_rate'], 10),
    )
    rate_15_day_rec = max(350, round_to_nearest(monthly_rec * 0.58, 10))
    daily_rec = max(25, round_to_nearest(rate_15_day_rec / 15.0, 5))

    security_deposit = max(
        500,
        round_to_nearest(estimated_current_value * profile['deposit_rate'], 100),
    )

    max_allowed_daily = max(
        daily_rec + 50,
        min(
            round_to_nearest(daily_rec * profile['max_price_multiplier'], 5),
            round_to_nearest((estimated_current_value * profile['max_15d_to_value_ratio']) / 15.0, 5),
        ),
    )
    warning_threshold_daily = round_to_nearest(daily_rec * profile['warning_multiplier'], 5)

    warning = ''
    is_unreasonable = False
    if proposed_daily_rate is not None:
        prop = float(proposed_daily_rate)
        if prop > max_allowed_daily:
            is_unreasonable = True
            warning = (
                f'Proposed daily rate (₹{int(round(prop)):,}/day) exceeds the fair limit of '
                f'₹{max_allowed_daily:,}/day for a device valued around ₹{estimated_current_value:,}.'
            )
        elif prop > warning_threshold_daily:
            warning = (
                f'Your proposed rate is above the recommended ₹{daily_rec:,}/day '
                f'(₹{rate_15_day_rec:,} for 15 days). Competitive pricing helps renters book faster.'
            )

    return {
        'category': category_slug,
        'condition': cond_code,
        'age_months': safe_age,
        'useful_life_months': profile['useful_life_months'],
        'depreciation_factor': round(depreciation_factor, 2),
        'estimated_value': estimated_current_value,
        'recommended_daily': daily_rec,
        'recommended_15_day': rate_15_day_rec,
        'recommended_monthly': monthly_rec,
        'security_deposit': security_deposit,
        'max_allowed_daily': max_allowed_daily,
        'warning_threshold_daily': warning_threshold_daily,
        'warning': warning,
        'is_unreasonable': is_unreasonable,
        'min_days': DEFAULT_MIN_DAYS,
        'max_days': DEFAULT_MAX_DAYS,
    }


def calculate_rental_quote(
    device_or_dict,
    days,
    handoff='pickup',
    promo_discount_rate=0.0,
):
    """
    Calculate duration-adjusted rental cost and transparent breakdown.
    Guarantees rental fee stays meaningfully below device purchase/estimated value.
    """
    if isinstance(device_or_dict, dict):
        daily = float(device_or_dict.get('dailyRate') or device_or_dict.get('rental_price') or 0)
        buy_price = float(
            device_or_dict.get('buyPrice')
            or device_or_dict.get('sale_price')
            or device_or_dict.get('original_price')
            or 0
        )
        cat_slug = device_or_dict.get('category') or 'laptops'
        cond = device_or_dict.get('condition') or 'VERY_GOOD'
        age = device_or_dict.get('ageMonths') or device_or_dict.get('age_months') or 12
        explicit_deposit = device_or_dict.get('securityDeposit') or device_or_dict.get('security_deposit')
    else:
        daily = float(device_or_dict.rental_price or 0)
        buy_price = float(device_or_dict.sale_price or device_or_dict.original_price or 0)
        cat_slug = device_or_dict.category.category_name.strip().lower().replace(' ', '-')
        cond = device_or_dict.device_condition
        age = getattr(device_or_dict, 'age_months', 12)
        explicit_deposit = device_or_dict.security_deposit

    d = max(DEFAULT_MIN_DAYS, min(DEFAULT_MAX_DAYS, int(days)))
    profile = get_category_profile(cat_slug)
    rec = calculate_recommended_pricing(buy_price or (daily * 120), cat_slug, cond, age)

    # Effective 30-day base calibrated from owner's daily rate (15d = 15 * daily * 0.98)
    # Using duration multiplier relative to 15-day reference so 15d ~= 15 * daily and longer terms discount fairly
    base_15 = daily * 15.0
    mult_d = compute_duration_multiplier(d)
    mult_15 = compute_duration_multiplier(15)
    raw_rental = base_15 * (mult_d / mult_15)

    # Cap total rental cost meaningfully below purchase value
    value_cap = (buy_price or rec['estimated_value']) * profile['max_rental_to_value_ratio']
    rental_charge = max(100, min(round_to_nearest(raw_rental, 10), round_to_nearest(value_cap, 10)))

    deposit = (
        int(round(float(explicit_deposit)))
        if explicit_deposit is not None and float(explicit_deposit) > 0
        else rec['security_deposit']
    )

    delivery_fee = int(DEFAULT_DELIVERY_FEE) if str(handoff).lower() == 'delivery' else 0
    promo_discount = round(rental_charge * float(promo_discount_rate or 0))
    total_payable = max(0, rental_charge + delivery_fee - promo_discount + deposit)

    return {
        'days': d,
        'daily_reference_rate': round(rental_charge / d, 2),
        'rental_charge': rental_charge,
        'security_deposit': deposit,
        'delivery_fee': delivery_fee,
        'promo_discount': promo_discount,
        'total_payable': total_payable,
        'owner_estimated_payout': max(0, rental_charge - promo_discount),
        'deposit_note': 'Security deposit is held separately and refunded after safe return.',
    }
