// Storefront runtime, security helpers & backend adapter for RentIT (HTML/CSS/JS)
// Backend handoff: set `apiBase` to your backend origin (e.g. 'http://127.0.0.1:8000' or '/api').
// Leave '' for local static preview using localStorage (auto-uses origin when served on port 8000).
window.RENTIT_CONFIG = Object.freeze({
  apiBase: window.location.origin,
});

const SESSION_KEY = 'rentit_demo_user';
const PRODUCTS_KEY = 'rentit_catalog_v1';
const SITE_CONFIG_KEY = 'rentit_site_config_v1';
const CART_KEY = 'rentit_cart_v1';
const COMPARE_KEY = 'rentit_compare_v1';
const WALLET_KEY = 'rentit_wallet_v1';
const ACCOUNT_KEY = 'rentit_account_v1';

const DEFAULT_MIN_DAYS = 15;
const DEFAULT_MAX_DAYS = 180;
const ESTIMATED_DISPATCH_LEAD_DAYS = 2;

const CATEGORY_LABELS = Object.freeze({
  laptops: 'LAPTOPS',
  projectors: 'PROJECTORS',
  cameras: 'CAMERAS',
  'gaming-consoles': 'GAMING CONSOLES',
});

const CATEGORY_COMPARE_SCHEMA = Object.freeze({
  laptops: [
    ['processor', 'Processor'],
    ['ram', 'RAM'],
    ['storage', 'Storage'],
    ['gpu', 'GPU'],
    ['screen_size', 'Screen size'],
  ],
  projectors: [
    ['resolution', 'Resolution'],
    ['brightness', 'Brightness'],
    ['projection_tech', 'Projection tech'],
    ['connectivity', 'Connectivity'],
    ['throw_portability', 'Throw / portability'],
  ],
  cameras: [
    ['sensor', 'Sensor'],
    ['megapixels', 'Resolution'],
    ['lens_mount', 'Lens / mount'],
    ['video', 'Video capability'],
    ['accessories', 'Included power / media'],
  ],
  'gaming-consoles': [
    ['play_style', 'Play style'],
    ['storage', 'Storage'],
    ['output', 'Video output'],
    ['controllers', 'Controllers included'],
  ],
});

const CATEGORY_PRICING_PROFILES = Object.freeze({
  laptops: {
    usefulLifeMonths: 48,
    annualDepreciationRate: 0.18,
    monthlyYieldRate: 0.075,
    depositRate: 0.15,
    maxPriceMultiplier: 1.5,
    warningMultiplier: 1.25,
    maxRentalToValueRatio: 0.6,
    max15dToValueRatio: 0.25,
  },
  projectors: {
    usefulLifeMonths: 48,
    annualDepreciationRate: 0.16,
    monthlyYieldRate: 0.075,
    depositRate: 0.15,
    maxPriceMultiplier: 1.5,
    warningMultiplier: 1.25,
    maxRentalToValueRatio: 0.6,
    max15dToValueRatio: 0.25,
  },
  cameras: {
    usefulLifeMonths: 60,
    annualDepreciationRate: 0.14,
    monthlyYieldRate: 0.08,
    depositRate: 0.18,
    maxPriceMultiplier: 1.5,
    warningMultiplier: 1.25,
    maxRentalToValueRatio: 0.6,
    max15dToValueRatio: 0.25,
  },
  'gaming-consoles': {
    usefulLifeMonths: 60,
    annualDepreciationRate: 0.15,
    monthlyYieldRate: 0.085,
    depositRate: 0.15,
    maxPriceMultiplier: 1.5,
    warningMultiplier: 1.25,
    maxRentalToValueRatio: 0.6,
    max15dToValueRatio: 0.25,
  },
});

const CONDITION_FACTORS = Object.freeze({
  NEW: 1.0,
  LIKE_NEW: 0.94,
  VERY_GOOD: 0.86,
  GOOD: 0.78,
  FAIR: 0.68,
});

function roundToNearest(val, step = 10) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n / step) * step;
}

function normalizeConditionCode(condition) {
  const text = String(condition || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (Object.prototype.hasOwnProperty.call(CONDITION_FACTORS, text)) return text;
  const lower = String(condition || '').trim().toLowerCase();
  if (lower.includes('like')) return 'LIKE_NEW';
  if (lower.includes('very')) return 'VERY_GOOD';
  if (lower.includes('fair')) return 'FAIR';
  if (lower.includes('new')) return 'NEW';
  return 'GOOD';
}

function computeDurationMultiplier(days) {
  const d = Math.max(DEFAULT_MIN_DAYS, Math.min(DEFAULT_MAX_DAYS, Math.round(Number(days) || DEFAULT_MIN_DAYS)));
  if (d <= 30) return 0.58 + ((d - 15) / 15) * 0.42;
  if (d <= 90) return (d / 30) * 0.92;
  return (d / 30) * 0.82;
}

function calculateRecommendedPricing({
  marketValue,
  category = 'laptops',
  condition = 'VERY_GOOD',
  ageMonths = 12,
  proposedDailyRate = null,
}) {
  const catSlug = normalizeCategory(category);
  const profile = CATEGORY_PRICING_PROFILES[catSlug] || CATEGORY_PRICING_PROFILES.laptops;
  const condCode = normalizeConditionCode(condition);
  const condFactor = CONDITION_FACTORS[condCode] || 0.86;
  const rawVal = Math.max(1000, Number(marketValue) || 40000);
  const safeAge = Math.max(0, Math.min(profile.usefulLifeMonths, Math.round(Number(ageMonths) || 0)));

  const depreciationFactor = Math.max(0.35, 1 - (safeAge / 12) * profile.annualDepreciationRate);
  const estimatedValue = Math.max(1000, roundToNearest(rawVal * depreciationFactor * condFactor, 50));
  const recommendedMonthly = Math.max(600, roundToNearest(estimatedValue * profile.monthlyYieldRate, 10));
  const recommended15Day = Math.max(350, roundToNearest(recommendedMonthly * 0.58, 10));
  const recommendedDaily = Math.max(25, roundToNearest(recommended15Day / 15, 5));
  const securityDeposit = Math.max(500, roundToNearest(estimatedValue * profile.depositRate, 100));

  const maxAllowedDaily = Math.max(
    recommendedDaily + 50,
    Math.min(
      roundToNearest(recommendedDaily * profile.maxPriceMultiplier, 5),
      roundToNearest((estimatedValue * profile.max15dToValueRatio) / 15, 5)
    )
  );
  const warningThresholdDaily = roundToNearest(recommendedDaily * profile.warningMultiplier, 5);

  let warning = '';
  let isUnreasonable = false;
  if (proposedDailyRate !== null && proposedDailyRate !== undefined && proposedDailyRate !== '') {
    const prop = Number(proposedDailyRate);
    if (Number.isFinite(prop)) {
      if (prop > maxAllowedDaily) {
        isUnreasonable = true;
        warning = `Proposed rate (${formatInr(prop)}/day) exceeds the fair limit (${formatInr(maxAllowedDaily)}/day) for a device valued around ${formatInr(estimatedValue)}.`;
      } else if (prop > warningThresholdDaily) {
        warning = `Your proposed rate is above the recommended ${formatInr(recommendedDaily)}/day (${formatInr(recommended15Day)} for 15 days). Competitive rates book faster.`;
      }
    }
  }

  return {
    category: catSlug,
    condition: condCode,
    ageMonths: safeAge,
    estimatedValue,
    recommendedDaily,
    recommended15Day,
    recommendedMonthly,
    securityDeposit,
    maxAllowedDaily,
    warningThresholdDaily,
    warning,
    isUnreasonable,
    minDays: DEFAULT_MIN_DAYS,
    maxDays: DEFAULT_MAX_DAYS,
  };
}

function calculateRentalQuote(product, days, handoff = 'pickup', promoRate = 0) {
  const d = Math.max(DEFAULT_MIN_DAYS, Math.min(DEFAULT_MAX_DAYS, Math.round(Number(days) || DEFAULT_MIN_DAYS)));
  const catSlug = normalizeCategory(product?.category);
  const profile = CATEGORY_PRICING_PROFILES[catSlug] || CATEGORY_PRICING_PROFILES.laptops;
  const daily = Number(product?.dailyRate || 0);
  const buyOrOrig = Number(product?.buyPrice || product?.originalPrice || 0);
  const rec = calculateRecommendedPricing({
    marketValue: buyOrOrig || daily * 120,
    category: catSlug,
    condition: product?.condition || 'VERY_GOOD',
    ageMonths: product?.ageMonths ?? 12,
  });

  const base15 = daily * 15;
  const multD = computeDurationMultiplier(d);
  const mult15 = computeDurationMultiplier(15);
  const rawRental = base15 * (multD / mult15);
  const valueCap = (buyOrOrig || rec.estimatedValue) * profile.maxRentalToValueRatio;
  const rentalCharge = Math.max(100, Math.min(roundToNearest(rawRental, 10), roundToNearest(valueCap, 10)));
  const deposit =
    Number(product?.securityDeposit) > 0 ? Math.round(Number(product.securityDeposit)) : rec.securityDeposit;
  const deliveryFee = handoff === 'delivery' ? 150 : 0;
  const promoDiscount = Math.round(rentalCharge * (Number(promoRate) || 0));
  const totalPayable = Math.max(0, rentalCharge + deliveryFee - promoDiscount + deposit);

  return {
    days: d,
    rentalCharge,
    securityDeposit: deposit,
    deliveryFee,
    promoDiscount,
    totalPayable,
  };
}

function makeSeedProduct(item) {
  const pricing = calculateRecommendedPricing({
    marketValue: item.originalPrice,
    category: item.category,
    condition: item.condition,
    ageMonths: item.ageMonths,
  });
  return {
    ...item,
    categoryLabel: CATEGORY_LABELS[item.category],
    dailyRate: pricing.recommendedDaily,
    rate15Day: pricing.recommended15Day,
    monthlyRate: pricing.recommendedMonthly,
    securityDeposit: pricing.securityDeposit,
    published: true,
  };
}

const DEFAULT_PRODUCTS = [
  makeSeedProduct({
    id: 'epson-home-cinema-1080',
    name: 'Epson Home Cinema 1080',
    category: 'projectors',
    originalPrice: 48000,
    buyPrice: 36465,
    ageMonths: 12,
    condition: 'Very good condition',
    shortSpec: 'Full HD 3LCD projector · 3,400 lm',
    owner: 'Maya Chen',
    rating: '4.9 (24)',
    location: 'Bengaluru, IN',
    image: './assets/product-epson-1080.png',
