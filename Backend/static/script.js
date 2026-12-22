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
    gallery: [
      './assets/product-epson-1080.png',
      './assets/product-epson-rear.png',
      './assets/product-epson-accessories.png',
    ],
    specDetails: {
      resolution: '1920 × 1080 (Full HD)',
      brightness: '3,400 lumens',
      projection_tech: '3-chip 3LCD',
      connectivity: '2 × HDMI, USB-A, Audio Out',
      throw_portability: 'Standard throw · 2.8 kg',
    },
    specs: [
      ['Resolution', '1920 × 1080 (Full HD)'],
      ['Brightness', '3,400 lumens'],
      ['Projection tech', '3-chip 3LCD'],
      ['Connectivity', '2 × HDMI, USB-A, Audio Out'],
    ],
    notes: 'Light wear on the case. Remote, HDMI cable, and power cord included.',
  }),
  makeSeedProduct({
    id: 'benq-th575',
    name: 'BenQ TH575',
    category: 'projectors',
    originalPrice: 52000,
    buyPrice: 40715,
    ageMonths: 8,
    condition: 'Like new condition',
    shortSpec: 'Full HD DLP projector · 3,800 lm',
    owner: 'Jordan Lee',
    rating: '4.8 (18)',
    location: 'Mumbai, IN',
    image: './assets/product-benq-th575.png',
    gallery: ['./assets/product-benq-th575.png'],
    specDetails: {
      resolution: '1920 × 1080 (Full HD)',
      brightness: '3,800 lumens',
      projection_tech: 'DLP Low-Latency (16ms)',
      connectivity: '2 × HDMI, USB-A, RS-232',
      throw_portability: 'Short-medium throw · 2.5 kg',
    },
    specs: [
      ['Resolution', '1920 × 1080 (Full HD)'],
      ['Brightness', '3,800 lumens'],
      ['Projection tech', 'DLP Low-Latency (16ms)'],
      ['Connectivity', '2 × HDMI, USB-A, RS-232'],
    ],
    notes: 'Includes original remote, HDMI cable, and padded carry sleeve.',
  }),
  makeSeedProduct({
    id: 'anker-nebula-capsule-3',
    name: 'Anker Nebula Capsule 3',
    category: 'projectors',
    originalPrice: 38000,
    buyPrice: 29665,
    ageMonths: 14,
    condition: 'Good condition',
    shortSpec: 'Portable Full HD Google TV projector',
    owner: 'Nina Patel',
    rating: '4.9 (31)',
    location: 'Delhi, IN',
    image: './assets/product-nebula-capsule.png',
    gallery: ['./assets/product-nebula-capsule.png'],
    specDetails: {
      resolution: '1920 × 1080 (Full HD)',
      brightness: '200 ANSI lumens',
      projection_tech: 'Laser / DLP Portable',
      connectivity: 'HDMI, USB-C, Wi-Fi, Bluetooth',
      throw_portability: 'Ultra-portable · 2.5 hr battery',
    },
    specs: [
      ['Resolution', '1920 × 1080 (Full HD)'],
      ['Brightness', '200 ANSI lumens'],
      ['Projection tech', 'Laser / DLP Portable'],
      ['Connectivity', 'HDMI, USB-C, Wi-Fi, Bluetooth'],
    ],
    notes: 'Compact portable projector with USB-C charger and mini tripod.',
  }),
  makeSeedProduct({
    id: 'macbook-air-m3',
    name: 'MacBook Air 13″ (M3)',
    category: 'laptops',
    originalPrice: 99900,
    buyPrice: 80665,
    ageMonths: 7,
    condition: 'Like new condition',
    shortSpec: '13.6″ Liquid Retina · 16 GB RAM',
    owner: 'Alex Rivera',
    rating: '5.0 (14)',
    location: 'Pune, IN',
    image: './assets/product-macbook-air.png',
    gallery: ['./assets/product-macbook-air.png'],
    specDetails: {
      processor: 'Apple M3 (8-core CPU)',
      ram: '16 GB Unified',
      storage: '512 GB SSD',
      gpu: '10-core Apple GPU',
      screen_size: '13.6″ Liquid Retina (60 Hz)',
    },
    specs: [
      ['Processor', 'Apple M3 (8-core CPU)'],
      ['RAM', '16 GB Unified'],
      ['Storage', '512 GB SSD'],
      ['GPU', '10-core Apple GPU'],
      ['Screen size', '13.6″ Liquid Retina (60 Hz)'],
    ],
    notes: 'Lightweight Mac for everyday work, coding, and travel. MagSafe charger included.',
  }),
  makeSeedProduct({
    id: 'thinkpad-x1-carbon-gen12',
    name: 'ThinkPad X1 Carbon Gen 12',
    category: 'laptops',
    originalPrice: 112000,
    buyPrice: 76415,
    ageMonths: 11,
    condition: 'Very good condition',
    shortSpec: '14″ Anti-glare · Core Ultra 7 · 16 GB',
    owner: 'Taylor Kim',
    rating: '4.7 (11)',
    location: 'Hyderabad, IN',
    image: './assets/product-thinkpad-x1.png',
    gallery: ['./assets/product-thinkpad-x1.png'],
    specDetails: {
      processor: 'Intel Core Ultra 7 155U',
      ram: '16 GB LPDDR5x',
      storage: '512 GB NVMe SSD',
      gpu: 'Intel Graphics (Integrated)',
      screen_size: '14.0″ WUXGA Anti-glare',
    },
    specs: [
      ['Processor', 'Intel Core Ultra 7 155U'],
      ['RAM', '16 GB LPDDR5x'],
      ['Storage', '512 GB NVMe SSD'],
      ['GPU', 'Intel Graphics (Integrated)'],
      ['Screen size', '14.0″ WUXGA Anti-glare'],
    ],
    notes: 'Business laptop with compact 14-inch chassis and USB-C charger.',
  }),
  makeSeedProduct({
    id: 'rog-zephyrus-g14',
    name: 'ROG Zephyrus G14 (2024)',
    category: 'laptops',
    originalPrice: 145000,
    buyPrice: 106165,
    ageMonths: 6,
    condition: 'Like new condition',
    shortSpec: '14″ 120 Hz OLED · RTX 4060 · 16 GB',
    owner: 'Samir Rao',
    rating: '4.9 (22)',
    location: 'Chennai, IN',
    image: './assets/product-rog-g14.png',
    gallery: ['./assets/product-rog-g14.png'],
    specDetails: {
      processor: 'AMD Ryzen 9 8945HS',
      ram: '16 GB LPDDR5X',
      storage: '1 TB PCIe 4.0 SSD',
      gpu: 'NVIDIA GeForce RTX 4060 8GB',
      screen_size: '14.0″ 3K 120 Hz OLED',
    },
    specs: [
      ['Processor', 'AMD Ryzen 9 8945HS'],
      ['RAM', '16 GB LPDDR5X'],
      ['Storage', '1 TB PCIe 4.0 SSD'],
      ['GPU', 'NVIDIA GeForce RTX 4060 8GB'],
      ['Screen size', '14.0″ 3K 120 Hz OLED'],
    ],
    notes: 'Compact creator & gaming laptop with dedicated RTX GPU and 180W power brick.',
  }),
  makeSeedProduct({
    id: 'sony-a7-iv',
    name: 'Sony a7 IV',
    category: 'cameras',
    originalPrice: 215000,
    buyPrice: 161415,
    ageMonths: 12,
    condition: 'Very good condition',
    shortSpec: 'Full frame · 33 MP · 4K 60p',
    owner: 'Maya Chen',
    rating: '4.9 (24)',
    location: 'Bengaluru, IN',
    image: './assets/product-sony-a7iv.png',
    gallery: ['./assets/product-sony-a7iv.png'],
    specDetails: {
      sensor: '35mm Full-frame Exmor R CMOS',
      megapixels: '33.0 MP',
      lens_mount: 'Sony E-mount (28-70mm kit)',
      video: '4K 60p 10-bit 4:2:2',
      accessories: '2 × NP-FZ100 batteries, 64GB SD',
    },
    specs: [
      ['Sensor', '35mm Full-frame Exmor R CMOS'],
      ['Resolution', '33.0 MP'],
      ['Lens / mount', 'Sony E-mount (28-70mm kit)'],
      ['Video', '4K 60p 10-bit 4:2:2'],
    ],
    notes: 'Hybrid full-frame body for photos and video with 2 batteries.',
  }),
  makeSeedProduct({
    id: 'canon-eos-r6-mark-ii',
    name: 'Canon EOS R6 Mark II',
    category: 'cameras',
    originalPrice: 210000,
    buyPrice: 165665,
    ageMonths: 8,
    condition: 'Like new condition',
    shortSpec: 'Full frame · 24.2 MP · 40 fps',
    owner: 'Elena Brooks',
    rating: '4.9 (19)',
    location: 'Bengaluru, IN',
    image: './assets/product-canon-r6.png',
    gallery: ['./assets/product-canon-r6.png'],
    specDetails: {
      sensor: '35mm Full-frame CMOS',
      megapixels: '24.2 MP',
      lens_mount: 'Canon RF (24-105mm f/4-7.1)',
      video: '4K 60p Oversampled',
      accessories: '2 × LP-E6NH batteries, charger',
    },
    specs: [
      ['Sensor', '35mm Full-frame CMOS'],
      ['Resolution', '24.2 MP'],
      ['Lens / mount', 'Canon RF (24-105mm f/4-7.1)'],
      ['Video', '4K 60p Oversampled'],
    ],
    notes: 'Full-frame body for fast-moving subjects with RF kit lens.',
  }),
  makeSeedProduct({
    id: 'fujifilm-xt5',
    name: 'Fujifilm X-T5',
    category: 'cameras',
    originalPrice: 155000,
    buyPrice: 118915,
    ageMonths: 10,
    condition: 'Very good condition',
    shortSpec: 'APS-C · 40.2 MP · Film sims',
    owner: 'Nina Patel',
    rating: '4.9 (31)',
    location: 'Delhi, IN',
    image: './assets/product-fujifilm-xt5.png',
    gallery: ['./assets/product-fujifilm-xt5.png'],
    specDetails: {
      sensor: 'APS-C X-Trans CMOS 5 HR',
      megapixels: '40.2 MP',
      lens_mount: 'Fujifilm X (18-55mm f/2.8-4)',
      video: '6.2K 30p / 4K 60p',
      accessories: '2 × NP-W235 batteries, strap',
    },
    specs: [
      ['Sensor', 'APS-C X-Trans CMOS 5 HR'],
      ['Resolution', '40.2 MP'],
      ['Lens / mount', 'Fujifilm X (18-55mm f/2.8-4)'],
      ['Video', '6.2K 30p / 4K 60p'],
    ],
    notes: 'Compact body focused on still photography with XF lens.',
  }),
  makeSeedProduct({
    id: 'playstation-5',
    name: 'PlayStation 5',
    category: 'gaming-consoles',
    originalPrice: 49990,
