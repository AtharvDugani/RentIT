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
    buyPrice: 35615,
    ageMonths: 14,
    condition: 'Very good condition',
    shortSpec: 'TV Console · 825 GB SSD · 4K 120 Hz',
    owner: 'Marcus Vance',
    rating: '4.8 (27)',
    location: 'Mumbai, IN',
    image: './assets/product-ps5.png',
    gallery: ['./assets/product-ps5.png'],
    specDetails: {
      play_style: 'Home TV Console (Disc)',
      storage: '825 GB Custom NVMe SSD',
      output: 'Up to 4K 120 Hz HDR',
      controllers: '1 × DualSense Wireless Controller',
    },
    specs: [
      ['Play style', 'Home TV Console (Disc)'],
      ['Storage', '825 GB Custom NVMe SSD'],
      ['Output', 'Up to 4K 120 Hz HDR'],
      ['Controllers', '1 × DualSense Wireless Controller'],
    ],
    notes: 'Disc console with DualSense controller and HDMI 2.1 cable.',
  }),
  makeSeedProduct({
    id: 'xbox-series-x',
    name: 'Xbox Series X',
    category: 'gaming-consoles',
    originalPrice: 49990,
    buyPrice: 33915,
    ageMonths: 16,
    condition: 'Good condition',
    shortSpec: 'TV Console · 1 TB SSD · 4K 120 Hz',
    owner: 'Jordan Lee',
    rating: '4.8 (18)',
    location: 'Mumbai, IN',
    image: './assets/product-xbox-x.png',
    gallery: ['./assets/product-xbox-x.png'],
    specDetails: {
      play_style: 'Home TV Console (Disc)',
      storage: '1 TB Custom NVMe SSD',
      output: 'Up to 4K 120 Hz Dolby Vision',
      controllers: '1 × Xbox Wireless Controller',
    },
    specs: [
      ['Play style', 'Home TV Console (Disc)'],
      ['Storage', '1 TB Custom NVMe SSD'],
      ['Output', 'Up to 4K 120 Hz Dolby Vision'],
      ['Controllers', '1 × Xbox Wireless Controller'],
    ],
    notes: 'Black 1 TB model with disc drive and wireless controller.',
  }),
  makeSeedProduct({
    id: 'nintendo-switch-oled',
    name: 'Nintendo Switch OLED',
    category: 'gaming-consoles',
    originalPrice: 31999,
    buyPrice: 23715,
    ageMonths: 8,
    condition: 'Like new condition',
    shortSpec: 'Hybrid Handheld/TV · 64 GB · 7″ OLED',
    owner: 'Maya Chen',
    rating: '4.9 (24)',
    location: 'Bengaluru, IN',
    image: './assets/product-switch-oled.png',
    gallery: ['./assets/product-switch-oled.png'],
    specDetails: {
      play_style: 'Hybrid Handheld / Docked TV',
      storage: '64 GB Internal (+ microSD slot)',
      output: '7″ OLED 720p / 1080p Docked',
      controllers: '2 × Joy-Con + Grip',
    },
    specs: [
      ['Play style', 'Hybrid Handheld / Docked TV'],
      ['Storage', '64 GB Internal (+ microSD slot)'],
      ['Output', '7″ OLED 720p / 1080p Docked'],
      ['Controllers', '2 × Joy-Con + Grip'],
    ],
    notes: 'Play handheld, tabletop, or TV. Dock and protective case included.',
  }),
];

const DEFAULT_BUNDLES = [
  {
    id: 'student-study-setup',
    title: 'Student Study & Dev Setup',
    intendedUse: 'Student setup',
    category: 'laptops',
    categoryLabel: 'LAPTOPS',
    description: 'MacBook Air 13″ (M3) paired with essential ergonomic and connectivity accessories for semesters, projects, and coding.',
    deviceIds: ['macbook-air-m3'],
    accessories: [
      { name: '7-in-1 USB-C HDMI Hub', dailyRate: 15 },
      { name: 'Foldable Aluminum Laptop Stand', dailyRate: 12 },
      { name: 'Padded 14″ Travel Sleeve', dailyRate: 8 },
    ],
    discountPercent: 15,
  },
  {
    id: 'gaming-console-party-setup',
    title: 'Gaming Night Console Setup',
    intendedUse: 'Gaming setup',
    category: 'gaming-consoles',
    categoryLabel: 'GAMING CONSOLES',
    description: 'PlayStation 5 with an extra DualSense controller, charging station, and wireless gaming headset for multiplayer sessions.',
    deviceIds: ['playstation-5'],
    accessories: [
      { name: 'Extra DualSense Wireless Controller', dailyRate: 20 },
      { name: 'Dual Controller Charging Station', dailyRate: 10 },
      { name: 'Wireless Gaming Headset', dailyRate: 18 },
    ],
    discountPercent: 18,
  },
  {
    id: 'photography-shoot-setup',
    title: 'Photography & Video Shoot Setup',
    intendedUse: 'Photography setup',
    category: 'cameras',
    categoryLabel: 'CAMERAS',
    description: 'Sony a7 IV full-frame kit bundled with a fluid-head tripod, dual 128 GB V90 SD cards, and weatherproof sling bag.',
    deviceIds: ['sony-a7-iv'],
    accessories: [
      { name: 'Compact Fluid-Head Tripod', dailyRate: 25 },
      { name: '128 GB UHS-II V90 SD Card Pair', dailyRate: 18 },
      { name: 'Weatherproof Camera Sling Bag', dailyRate: 14 },
    ],
    discountPercent: 15,
  },
  {
    id: 'presentation-cinema-setup',
    title: 'Presentation & Cinema Setup',
    intendedUse: 'Presentation setup',
    category: 'projectors',
    categoryLabel: 'PROJECTORS',
    description: 'Epson Home Cinema 1080 Full HD projector paired with a foldable 100″ screen, tripod mount, and wireless presenter.',
    deviceIds: ['epson-home-cinema-1080'],
    accessories: [
      { name: '100″ Foldable Projector Screen', dailyRate: 22 },
      { name: 'Height-Adjustable Projector Tripod', dailyRate: 15 },
      { name: 'Wireless Presentation Clicker + 5m HDMI', dailyRate: 10 },
    ],
    discountPercent: 20,
  },
];

const DEFAULT_SITE_CONFIG = {
  maintenanceMode: false,
  maintenanceMessage: 'Scheduled storefront maintenance in progress.',
  brand: {
    wordmark: 'rentIT',
    headerCta: 'Browse rentals',
  },
  home: {
    heroBadge: 'Tech rentals',
    heroTitle1: 'Rent the tech',
    heroTitle2: 'you need',
    heroSubtitle:
      'A laptop for work, a camera for your next shoot, or a PS5 for game night. Get the gear without buying it outright.',
    heroImage: './assets/hero-gear.png',
    guestNote: 'Browse without an account. Sign in to manage rentals or list a device.',
    catEyebrow: 'Shop by category',
    catTitle: 'Find your next rental',
    viewAllLabel: 'View all gear',
    catTitle0: 'Laptops',
    catDesc0: 'Portable setups for work and study.',
    catImg0: './assets/category-laptops.png',
    catTitle1: 'Projectors',
    catDesc1: 'Big-screen setups for movies and presentations.',
    catImg1: './assets/product-epson-1080.png',
    catTitle2: 'Cameras',
    catDesc2: 'Gear for photo and video shoots.',
    catImg2: './assets/category-cameras.png',
    catTitle3: 'Gaming consoles',
    catDesc3: 'PS5 and gear for your next game night.',
    catImg3: './assets/category-consoles.png',
    howEyebrow: 'How it works',
    howStep0: 'Choose your gear',
    howStep1: 'Set return date from delivery',
    howStep2: 'Use it, then return it',
    closingTitle: 'What do you need next?',
    closingSubtitle: 'Find gear for your next project, trip, or game night.',
    closingCta: 'Browse rentals',
  },
  productsPage: {
    eyebrow: 'Marketplace / Search',
    title: 'Products',
    subtitle: 'Browse projectors, laptops, cameras, and gaming consoles.',
    searchPlaceholder: 'Search by device or brand',
  },
  loginPage: {
    showcaseEyebrow: 'RentIT collection',
    showcaseTitle: 'Laptops, cameras, and gaming consoles',
    cardEyebrow: 'Your rentIT account',
    cardTitle: 'Sign in to rentIT',
    cardSubtitle: 'Sign in to manage your rentals',
  },
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"'`]/g, (ch) => {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
      '`': '&#96;',
    };
    return map[ch];
  });
}

function sanitizeUrl(value, fallback = './assets/hero-gear.png') {
  const raw = String(value ?? '').trim();
  if (!raw) return fallback;
  if (/^(\.\/|\/(?!\/))/.test(raw)) return raw;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(raw)) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function isAdminRole(role) {
  return role === 'admin' || role === 'superadmin';
}

function formatInr(amount) {
  const num = Number(amount);
  const safeNum = Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
  return `₹${safeNum.toLocaleString('en-IN')}`;
}

function normalizeCategory(cat) {
  const key = String(cat ?? '').trim().toLowerCase().replace(/\s+/g, '-');
  return Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, key) ? key : 'laptops';
}

function normalizeProduct(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name ?? '').trim();
  const id = String(raw.id ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');
  if (!name || !id) return null;

  const category = normalizeCategory(raw.category);
  const dailyRate = Math.round(Number(raw.dailyRate));
  const buyPrice = Math.round(Number(raw.buyPrice));
  const originalPrice = Math.round(Number(raw.originalPrice || raw.buyPrice || 0));
  if (!Number.isFinite(dailyRate) || dailyRate < 1) return null;

  const image = sanitizeUrl(raw.image, './assets/product-epson-1080.png');
  const galleryRaw = Array.isArray(raw.gallery) ? raw.gallery : [image];
  const gallery = galleryRaw.map((src) => sanitizeUrl(src, '')).filter(Boolean);
  if (gallery.length === 0) gallery.push(image);

  const specsRaw = Array.isArray(raw.specs) ? raw.specs : [];
  const specs = specsRaw
    .filter((pair) => Array.isArray(pair) && pair.length >= 2)
    .map(([k, v]) => [String(k).trim(), String(v).trim()])
    .filter(([k, v]) => k && v);

  const specDetails = {};
  if (raw.specDetails && typeof raw.specDetails === 'object' && !Array.isArray(raw.specDetails)) {
    for (const [k, v] of Object.entries(raw.specDetails)) {
      if (String(k).trim() && String(v).trim()) {
        specDetails[String(k).trim()] = String(v).trim();
      }
    }
  } else {
    specs.forEach(([k, v]) => {
      specDetails[k.toLowerCase().replace(/\s+/g, '_')] = v;
    });
  }

  const ageMonths = Math.max(0, Math.round(Number(raw.ageMonths ?? 6) || 0));
  const condition = String(raw.condition ?? 'Very good condition').trim() || 'Very good condition';
  const rec = calculateRecommendedPricing({
    marketValue: originalPrice || buyPrice || dailyRate * 120,
    category,
    condition,
    ageMonths,
  });

  return {
    id,
    device_id: raw.device_id || null,
    name,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    dailyRate,
    rate15Day: Number(raw.rate15Day) > 0 ? Math.round(Number(raw.rate15Day)) : rec.recommended15Day,
    monthlyRate: Number(raw.monthlyRate) > 0 ? Math.round(Number(raw.monthlyRate)) : rec.recommendedMonthly,
    originalPrice: Number.isFinite(originalPrice) && originalPrice >= 0 ? originalPrice : 0,
    buyPrice: Number.isFinite(buyPrice) && buyPrice >= 0 ? buyPrice : 0,
    securityDeposit:
      Number(raw.securityDeposit) > 0 ? Math.round(Number(raw.securityDeposit)) : rec.securityDeposit,
    ageMonths,
    condition,
    shortSpec: String(raw.shortSpec ?? '').trim() || CATEGORY_LABELS[category],
    owner: String(raw.owner ?? 'RentIT Verified').trim() || 'RentIT Verified',
    ownerId: raw.ownerId ?? raw.owner_id ?? null,
    ownerEmail: String(raw.ownerEmail ?? '').trim(),
    rating: String(raw.rating ?? '5.0 (1)').trim() || '5.0 (1)',
    location: String(raw.location ?? 'India').trim() || 'India',
    image,
    gallery,
    specs,
    specDetails,
    notes: String(raw.notes ?? '').trim(),
    published: raw.published !== false,
    available: raw.available !== false,
  };
}

function copyAllowlistedSection(defaults, incoming, imageKeys = new Set()) {
  const result = {};
  const source = incoming && typeof incoming === 'object' ? incoming : {};
  for (const key of Object.keys(defaults)) {
    const defVal = defaults[key];
    const nextVal = source[key];
    if (imageKeys.has(key)) {
      result[key] = sanitizeUrl(nextVal, defVal);
    } else if (typeof defVal === 'string') {
      result[key] = typeof nextVal === 'string' && nextVal.trim() ? nextVal.trim() : defVal;
    } else {
      result[key] = defVal;
    }
  }
  return result;
}

function normalizeSiteConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const homeImgKeys = new Set(['heroImage', 'catImg0', 'catImg1', 'catImg2', 'catImg3']);
  return {
    maintenanceMode: source.maintenanceMode === true,
    maintenanceMessage:
      typeof source.maintenanceMessage === 'string' && source.maintenanceMessage.trim()
        ? source.maintenanceMessage.trim()
        : DEFAULT_SITE_CONFIG.maintenanceMessage,
    brand: copyAllowlistedSection(DEFAULT_SITE_CONFIG.brand, source.brand),
    home: copyAllowlistedSection(DEFAULT_SITE_CONFIG.home, source.home, homeImgKeys),
    productsPage: copyAllowlistedSection(DEFAULT_SITE_CONFIG.productsPage, source.productsPage),
    loginPage: copyAllowlistedSection(DEFAULT_SITE_CONFIG.loginPage, source.loginPage),
  };
}

function getApiBase() {
  const configured = String(window.RENTIT_CONFIG?.apiBase ?? '').replace(/\/+$/, '');
  if (configured) return configured;
  if (
    typeof window !== 'undefined' &&
    window.location &&
    window.location.port === '8000' &&
    String(window.location.protocol || '').startsWith('http')
  ) {
    return window.location.origin;
  }
  return '';
}

function getCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return '';
}

async function apiRequest(path, options = {}) {
  const base = getApiBase();
  if (!base) return null;
  const method = String(options.method || 'GET').toUpperCase();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrfToken = getCookie('csrftoken');
    if (csrfToken && !headers['X-CSRFToken']) {
      headers['X-CSRFToken'] = csrfToken;
    }
  }
  const response = await fetch(`${base}${path}`, {
    credentials: 'include',
    ...options,
    headers,
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const err = new Error(payload?.message || payload?.detail || `Request failed (${response.status})`);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }
  return payload;
}

function getProducts(includeHidden = false) {
  const stored = safeJsonParse(safeStorageGet(PRODUCTS_KEY), null);
  const rawList = Array.isArray(stored) ? stored : DEFAULT_PRODUCTS;
  const normalized = rawList.map(normalizeProduct).filter(Boolean);
  const list = normalized.length > 0 ? normalized : DEFAULT_PRODUCTS.map((p) => ({ ...p }));
  return includeHidden ? list : list.filter((p) => p.published !== false && p.available !== false);
}

async function syncProductsFromBackend() {
  if (!getApiBase()) return getProducts(false);
  try {
    const data = await apiRequest('/api/products', { method: 'GET' });
    if (Array.isArray(data)) {
      const normalized = data.map(normalizeProduct).filter(Boolean);
      safeStorageSet(PRODUCTS_KEY, normalized);
      return normalized.filter((p) => p.published !== false && p.available !== false);
    }
  } catch {
    // Keep cached fallback if backend is unreachable
  }
  return getProducts(false);
}

function getSiteConfig() {
  const stored = safeJsonParse(safeStorageGet(SITE_CONFIG_KEY), null);
  return normalizeSiteConfig(stored);
}

async function syncSiteConfigFromBackend() {
  if (!getApiBase()) return getSiteConfig();
  try {
    const data = await apiRequest('/api/site-config', { method: 'GET' });
    if (data && typeof data === 'object') {
      const normalized = normalizeSiteConfig(data);
      safeStorageSet(SITE_CONFIG_KEY, normalized);
      return normalized;
    }
  } catch {
    // Keep cached fallback
  }
  return getSiteConfig();
}

function getSession() {
  const parsed = safeJsonParse(safeStorageGet(SESSION_KEY), null);
  if (!parsed || typeof parsed.email !== 'string' || !parsed.email.trim()) return null;
  const role = parsed.role === 'superadmin' || parsed.role === 'admin' ? parsed.role : 'user';
  return {
    name: String(parsed.name || 'User').trim(),
    email: parsed.email.trim(),
    role,
  };
}

function saveSession(name, email, role = 'user', walletBalance = null) {
  const safeRole = role === 'superadmin' || role === 'admin' ? role : 'user';
  safeStorageSet(SESSION_KEY, {
    name: String(name || 'User').trim(),
    email: String(email || '').trim(),
    role: safeRole,
  });
  if (walletBalance !== null && walletBalance !== undefined) {
    safeStorageSet(WALLET_KEY, { balance: Number(walletBalance) || 0 });
  }
}

function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

function applySiteConfig(config) {
  const safeConfig = normalizeSiteConfig(config);
  const shell = document.querySelector('.page-shell');
  if (shell) {
    let notice = document.getElementById('site-maintenance-notice');
    if (safeConfig.maintenanceMode) {
      if (!notice) {
        notice = document.createElement('div');
        notice.id = 'site-maintenance-notice';
        notice.className = 'site-notice';
        notice.setAttribute('role', 'status');
        shell.prepend(notice);
      }
      notice.textContent = safeConfig.maintenanceMessage;
    } else if (notice) {
      notice.remove();
    }
  }

  const isSignupOpen = Boolean(document.getElementById('signup-form') && !document.getElementById('signup-form').hidden);
  document.querySelectorAll('[data-cms]').forEach((el) => {
    const path = el.dataset.cms || '';
    if (isSignupOpen && (path === 'loginPage.cardTitle' || path === 'loginPage.cardSubtitle')) return;
    const [section, key] = path.split('.');
    if (section && key && safeConfig[section] && typeof safeConfig[section][key] === 'string') {
      el.textContent = safeConfig[section][key];
    }
  });

  document.querySelectorAll('[data-cms-img]').forEach((img) => {
    const path = img.dataset.cmsImg || '';
    const [section, key] = path.split('.');
    if (section && key && safeConfig[section] && typeof safeConfig[section][key] === 'string') {
      img.src = sanitizeUrl(safeConfig[section][key], img.getAttribute('src') || './assets/hero-gear.png');
    }
  });

  const searchInput = document.getElementById('product-search');
  if (searchInput && safeConfig.productsPage.searchPlaceholder) {
    searchInput.placeholder = safeConfig.productsPage.searchPlaceholder;
  }
}

let siteToastTimer = null;
function showSiteToast(message) {
  let toast = document.getElementById('site-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'site-toast';
    toast.className = 'site-toast';
    toast.setAttribute('role', 'status');
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(siteToastTimer);
  siteToastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 2800);
}

function attachImgFallback(img, fallback = './assets/hero-gear.png') {
  if (!img) return;
  img.addEventListener(
    'error',
    () => {
      if (img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = '1';
      img.src = fallback;
    },
    { once: true }
  );
}

// Date Utilities (Delivery-driven rental policy: min 15d, max 180d)
function getEstimatedDeliveryDateStr() {
  const dt = new Date();
  dt.setDate(dt.getDate() + ESTIMATED_DISPATCH_LEAD_DAYS);
  return dt.toISOString().slice(0, 10);
}

function addDaysToIso(isoDate, days) {
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return getEstimatedDeliveryDateStr();
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

function diffDaysBetweenIso(startIso, endIso) {
  const s = new Date(`${startIso}T00:00:00`);
  const e = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return DEFAULT_MIN_DAYS;
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
}

// Authentication-dependent Header, Dropdown, Mobile Drawer & Bottom Footer Navigation
function renderFooterContent(footer) {
  const session = getSession();
  const isAdmin = Boolean(session && isAdminRole(session.role));
  const accountLinksHtml = session
    ? `
      ${isAdmin ? '<a href="./admin.html" class="site-footer__link" style="color:var(--accent-neon)">Admin Console</a>' : ''}
      <a href="./account.html?tab=dashboard" class="site-footer__link">Dashboard (${escapeHtml(session.name)})</a>
      <a href="./account.html?tab=rentals" class="site-footer__link">My rentals</a>
      <a href="./account.html?tab=listings" class="site-footer__link">My listings</a>
      <a href="./account.html?tab=messages" class="site-footer__link">Messages / Chat</a>
      <a href="./account.html?tab=profile" class="site-footer__link">Profile settings</a>
      <button type="button" class="site-footer__link" data-footer-signout="1" style="text-align:left">Sign out</button>
    `
    : `
      <a href="./login.html" class="site-footer__link">Sign in</a>
      <a href="./register.html" class="site-footer__link">Get started</a>
      <a href="./help.html" class="site-footer__link">Help &amp; FAQs</a>
    `;

  footer.innerHTML = `
    <div class="site-footer__inner">
      <div class="site-footer__brand">
        <a href="./index.html" class="site-footer__wordmark">rentIT</a>
        <p class="site-footer__tagline">
          Peer-to-peer tech rentals and resale across laptops, cameras, projectors, and consoles.
        </p>
      </div>
      <div class="site-footer__col">
        <span class="site-footer__heading">Marketplace &amp; Balance</span>
        <a href="./products.html" class="site-footer__link">Browse devices</a>
        <a href="./offers.html" class="site-footer__link">Setup bundles</a>
        <a href="./compare.html" class="site-footer__link">Compare devices</a>
        <a href="./cart.html" class="site-footer__link">Rental cart</a>
        <a href="./list-device.html" class="site-footer__link">Sell a device</a>
        ${session ? '<a href="./account.html?tab=wallet" class="site-footer__link">Wallet balance</a>' : ''}
      </div>
      <div class="site-footer__col">
        <span class="site-footer__heading">${session ? 'Profile &amp; Admin' : 'Get Started'}</span>
        ${accountLinksHtml}
      </div>
    </div>
    <div class="site-footer__bottom">
      <span>rentIT Marketplace · Prices in INR (₹) · Min 15d – Max 6m rentals</span>
      <span><a href="./help.html" style="text-decoration:underline">Help &amp; Support</a></span>
    </div>
  `;

  footer.querySelector('[data-footer-signout]')?.addEventListener('click', performSignOut);
}

function renderMobileDrawerLinks(drawer) {
  if (!drawer) return;
  const session = getSession();
  const publicLinks = [
    ['./index.html', 'Home'],
    ['./products.html', 'Browse devices'],
    ['./offers.html', 'Setup bundles'],
    ['./compare.html', 'Compare devices'],
    ['./cart.html', 'Rental cart'],
    ['./list-device.html', 'Sell a device'],
    ...(session ? [['./account.html?tab=wallet', 'Wallet']] : []),
    ['./help.html', 'Help & about us'],
  ];
  const authLinks = session
    ? [
        ...(isAdminRole(session.role) ? [['./admin.html', 'Admin Console']] : []),
        ['./account.html?tab=dashboard', 'Dashboard'],
        ['./account.html?tab=rentals', 'My rentals'],
        ['./account.html?tab=listings', 'My listings'],
        ['./account.html?tab=messages', 'Messages / Chat'],
        ['./account.html?tab=profile', 'Profile settings'],
      ]
    : [
        ['./login.html', 'Sign in'],
        ['./register.html', 'Get started'],
      ];

  drawer.innerHTML = '';

  const topActions = document.createElement('div');
  topActions.className = 'mobile-drawer__top-actions';
  topActions.innerHTML = `
    <a href="./account.html?tab=messages" class="mobile-drawer__circle-btn" aria-label="Chats" title="Chats">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
    </a>
    <a href="${session ? './account.html?tab=profile' : './login.html'}" class="mobile-drawer__circle-btn" aria-label="${session ? 'Profile' : 'Sign in'}" title="${session ? 'Profile' : 'Sign in'}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
    </a>
  `;
  drawer.appendChild(topActions);

  [...publicLinks, ...authLinks].forEach(([href, label]) => {
    const a = document.createElement('a');
    a.href = href;
    a.className = 'mobile-drawer__link';
    a.textContent = label;
    drawer.appendChild(a);
  });

  if (session) {
    const outBtn = document.createElement('button');
    outBtn.type = 'button';
    outBtn.className = 'mobile-drawer__link';
    outBtn.style.textAlign = 'left';
    outBtn.style.color = '#f9b2b2';
    outBtn.textContent = `Sign out (${session.name})`;
    outBtn.addEventListener('click', performSignOut);
    drawer.appendChild(outBtn);
  }
}

function updateAuthNavigation() {
  const session = getSession();
  const profileBtn = document.getElementById('profile-menu-btn');
  const dropdown = document.getElementById('profile-dropdown');
  const profileName = document.getElementById('profile-name');
  const profileEmail = document.getElementById('profile-email');
  const heroSignInBtn = document.getElementById('hero-signin-btn');
  const heroGuestNote = document.getElementById('hero-guest-note');
  const authLinks = document.querySelectorAll('.auth-only');
  const guestLinks = document.querySelectorAll('.guest-only');

  authLinks.forEach((el) => {
    el.hidden = !session;
  });
  guestLinks.forEach((el) => {
    el.hidden = Boolean(session);
  });

  // Menu bar = product-related and balance-related only (no profile/admin links)
  const navInner = document.querySelector('.marketplace-nav__inner');
  if (navInner) {
    navInner.querySelectorAll('[data-dynamic-auth-nav], a[href="./account.html"]').forEach((el) => el.remove());
    const searchEl = navInner.querySelector('.marketplace-nav__item--search');
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    const isWalletPage = window.location.pathname.endsWith('account.html') && tabParam === 'wallet';
    const isChatsPage = window.location.pathname.endsWith('account.html') && tabParam === 'messages';

    if (session) {
      const chatsLink = document.createElement('a');
      chatsLink.href = './account.html?tab=messages';
      chatsLink.className = `marketplace-nav__item${isChatsPage ? ' marketplace-nav__item--active' : ''}`;
      chatsLink.setAttribute('data-dynamic-auth-nav', '1');
      chatsLink.textContent = 'Chats';
      if (searchEl) navInner.insertBefore(chatsLink, searchEl);
      else navInner.appendChild(chatsLink);

      const a = document.createElement('a');
      a.href = './account.html?tab=wallet';
      a.className = `marketplace-nav__item${isWalletPage ? ' marketplace-nav__item--active' : ''}`;
      a.setAttribute('data-dynamic-auth-nav', '1');
      a.textContent = 'Wallet';
      if (searchEl) navInner.insertBefore(a, searchEl);
      else navInner.appendChild(a);
    } else {
      const a = document.createElement('a');
      a.href = './login.html';
      a.className = 'marketplace-nav__item';
      a.setAttribute('data-dynamic-auth-nav', '1');
      a.textContent = 'Sign in';
      if (searchEl) navInner.insertBefore(a, searchEl);
      else navInner.appendChild(a);
    }
  }

  if (profileBtn) {
    profileBtn.classList.toggle('profile-menu-btn--signed-in', Boolean(session));
  }
  if (profileName) profileName.textContent = session ? session.name : 'Guest';
  if (profileEmail) profileEmail.textContent = session ? session.email : 'Not signed in';
  if (heroSignInBtn) heroSignInBtn.hidden = Boolean(session);
  if (heroGuestNote) {
    heroGuestNote.textContent = session
      ? `Signed in as ${session.name} (${session.email}).`
      : 'Browse without an account. Sign in to manage rentals or list a device.';
  }

  // Profile icon tab = profile-related and admin-related only (no Wallet or duplicates)
  if (dropdown) {
    dropdown.querySelectorAll('[data-dropdown-nav]').forEach((el) => el.remove());
    if (session) {
      const signOutBtnEl = document.getElementById('sign-out-btn');
      const navItems = [
        ['./account.html?tab=dashboard', 'Dashboard'],
        ['./account.html?tab=rentals', 'My rentals'],
        ['./account.html?tab=orders', 'My orders'],
        ['./account.html?tab=listings', 'My listings'],
        ['./account.html?tab=wishlist', 'Wishlist'],
        ['./account.html?tab=messages', 'Messages / Chat'],
        ['./account.html?tab=notifications', 'Notifications'],
        ['./account.html?tab=profile', 'Profile settings'],
        ...(isAdminRole(session.role) ? [['./admin.html', 'Admin Console']] : []),
      ];
      navItems.forEach(([href, label]) => {
        const a = document.createElement('a');
        a.href = href;
        a.className = 'profile-dropdown__item';
        a.setAttribute('data-dropdown-nav', 'true');
        a.textContent = label;
        if (signOutBtnEl && signOutBtnEl.parentNode === dropdown) {
          dropdown.insertBefore(a, signOutBtnEl);
        } else {
          dropdown.appendChild(a);
        }
      });
    } else {
      dropdown.hidden = true;
    }
  }

  const drawer = document.getElementById('mobile-drawer');
  if (drawer) renderMobileDrawerLinks(drawer);

  const footer = document.getElementById('site-footer');
  if (footer) renderFooterContent(footer);
}

async function performSignOut() {
  if (getApiBase()) {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
  }
  clearSession();
  updateAuthNavigation();
  if (window.location.pathname.endsWith('account.html') || window.location.pathname.endsWith('admin.html')) {
    window.location.href = './index.html';
    return;
  }
  showSiteToast('Signed out cleanly.');
}

async function syncAuthSessionWithBackend() {
  if (!getApiBase()) return;
  try {
    const me = await apiRequest('/api/auth/me', { method: 'GET' });
    const user = me?.user || me;
    if (user && user.email) {
      saveSession(user.name || 'User', user.email, user.role || 'user', user.wallet_balance);
      updateAuthNavigation();
    }
  } catch (err) {
    if (err && err.status === 401 && getSession()) {
      clearSession();
      updateAuthNavigation();
    }
  }
}

function initHeaderSession() {
  const profileBtn = document.getElementById('profile-menu-btn');
  const dropdown = document.getElementById('profile-dropdown');
  const signOutBtn = document.getElementById('sign-out-btn');

  updateAuthNavigation();

  if (profileBtn && profileBtn.tagName === 'BUTTON') {
    profileBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!getSession()) {
        window.location.href = './login.html';
        return;
      }
      if (dropdown) dropdown.hidden = !dropdown.hidden;
    });
    document.addEventListener('click', (e) => {
      const wrap = profileBtn.closest('.profile-menu-wrap');
      if (dropdown && !dropdown.hidden && wrap && !wrap.contains(e.target)) {
        dropdown.hidden = true;
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dropdown && !dropdown.hidden) dropdown.hidden = true;
    });
  }

  if (signOutBtn) {
    signOutBtn.addEventListener('click', performSignOut);
  }

  initMobileDrawer();
  updateCartBadge();
}

function initMobileDrawer() {
  const header = document.querySelector('.site-header');
  const actions = document.querySelector('.site-header__actions');
  if (!header || !actions || document.getElementById('mobile-menu-btn')) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'mobile-menu-btn';
  btn.className = 'mobile-menu-btn';
  btn.setAttribute('aria-label', 'Toggle navigation menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  const drawer = document.createElement('nav');
  drawer.id = 'mobile-drawer';
  drawer.className = 'mobile-drawer';
  drawer.setAttribute('aria-label', 'Mobile navigation');
  drawer.hidden = true;
  renderMobileDrawerLinks(drawer);

  actions.appendChild(btn);
  header.appendChild(drawer);

  btn.addEventListener('click', () => {
    const nextOpen = drawer.hidden;
    drawer.hidden = !nextOpen;
    btn.setAttribute('aria-expanded', String(nextOpen));
  });
}

// Cart & Wishlist & Compare State
function getCart() {
  const parsed = safeJsonParse(safeStorageGet(CART_KEY), null);
  return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.id === 'string') : [];
}

function saveCart(items) {
  safeStorageSet(CART_KEY, items);
  updateCartBadge();
}

function addToCart(productId, mode = 'rent', days = DEFAULT_MIN_DAYS, extra = {}) {
  const sess = getSession();
  if (sess && sess.email) {
    const target = getProducts(true).find((p) => p.id === productId);
    if (target && target.ownerEmail && target.ownerEmail.toLowerCase() === sess.email.toLowerCase()) {
      showSiteToast('You cannot rent or buy your own listed device.');
      return getCart();
    }
  }
  const list = getCart();
  const safeDays = Math.max(DEFAULT_MIN_DAYS, Math.min(DEFAULT_MAX_DAYS, Math.round(Number(days) || DEFAULT_MIN_DAYS)));
  const existing = list.find((item) => item.id === productId && item.mode === mode);
  if (existing) {
    if (mode === 'rent') existing.days = safeDays;
    if (extra.endDate) existing.endDate = extra.endDate;
  } else {
    list.push({
      id: productId,
      mode: mode === 'buy' ? 'buy' : 'rent',
      days: safeDays,
      endDate: extra.endDate || addDaysToIso(getEstimatedDeliveryDateStr(), safeDays),
      bundleTitle: extra.bundleTitle || '',
    });
  }
  saveCart(list);
}

function updateCartBadge() {
  const count = getCart().length;
  document.querySelectorAll('#nav-cart-badge').forEach((badge) => {
    badge.textContent = String(count);
    badge.hidden = count === 0;
  });
}

function getCompareIds() {
  const parsed = safeJsonParse(safeStorageGet(COMPARE_KEY), null);
  return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string').slice(0, 3) : [];
}

function toggleCompareId(productId, catalog = getProducts(false)) {
  const target = catalog.find((p) => p.id === productId);
  if (!target) return { added: false, ids: getCompareIds(), error: 'Device not found.' };

  const ids = getCompareIds().filter((id) => catalog.some((p) => p.id === id));
  const idx = ids.indexOf(productId);
  if (idx >= 0) {
    ids.splice(idx, 1);
    safeStorageSet(COMPARE_KEY, ids);
    return { added: false, ids };
  }

  const firstItem = ids.length > 0 ? catalog.find((p) => p.id === ids[0]) : null;
  if (firstItem && firstItem.category !== target.category) {
    return {
      added: false,
      ids,
      categoryConflict: true,
      error: `Compare only allows same-category devices. Currently comparing ${firstItem.categoryLabel}; clear compare to switch to ${target.categoryLabel}.`,
    };
  }

  if (ids.length >= 3) ids.shift();
  ids.push(productId);
  safeStorageSet(COMPARE_KEY, ids);
  return { added: true, ids };
}

function getAccountActivity() {
  const fallback = { rentals: [], orders: [], owner_orders: [], listings: [], wishlist: [], notifications: [] };
  const parsed = safeJsonParse(safeStorageGet(ACCOUNT_KEY), null);
  if (!parsed) return fallback;
  return {
    rentals: Array.isArray(parsed.rentals) ? parsed.rentals : [],
    orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    owner_orders: Array.isArray(parsed.owner_orders) ? parsed.owner_orders : [],
    listings: Array.isArray(parsed.listings) ? parsed.listings : [],
    wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
  };
}

function recordAccountActivity(bucket, item) {
  if (!getSession()) return;
  const data = getAccountActivity();
  if (!Array.isArray(data[bucket])) return;
  data[bucket].unshift({
    id: String(item.id || ''),
    order_id: item.order_id || Date.now(),
    name: String(item.name || ''),
    price: String(item.price || ''),
    status: String(item.status || ''),
    status_code: String(item.status_code || ''),
    date: String(item.date || new Date().toLocaleDateString('en-IN')),
  });
  data.notifications.unshift({
    id: String(item.id || ''),
    name: `${item.name}: ${item.status}`,
    price: String(item.price || ''),
    status: 'New',
    date: new Date().toLocaleDateString('en-IN'),
  });
  safeStorageSet(ACCOUNT_KEY, data);
}

function isWishlisted(productId) {
  const act = getAccountActivity();
  return act.wishlist.some((w) => w.id === productId);
}

async function toggleWishlistItem(product) {
  if (!product) return false;
  const act = getAccountActivity();
  const exists = act.wishlist.some((w) => w.id === product.id);
  if (getApiBase() && getSession()) {
    try {
      if (exists) {
        await apiRequest(`/api/account/wishlist/${encodeURIComponent(product.id)}`, { method: 'DELETE' });
      } else {
        await apiRequest('/api/account/wishlist', {
          method: 'POST',
          body: JSON.stringify({ device: product.id }),
        });
      }
    } catch {
      // Fallback to local tracking if not logged in
    }
  }
  if (exists) {
    act.wishlist = act.wishlist.filter((w) => w.id !== product.id);
    safeStorageSet(ACCOUNT_KEY, act);
    return false;
  }
  act.wishlist.unshift({
    id: product.id,
    name: product.name,
    price: `${formatInr(product.dailyRate)} / day`,
    status: 'Saved',
    date: new Date().toLocaleDateString('en-IN'),
  });
  safeStorageSet(ACCOUNT_KEY, act);
  return true;
}

// Product Card Renderer (No View button; whole card clickable; child buttons stopPropagation)
function renderProductCardHtml(p, { compareSet = new Set(), showCompareBtn = true } = {}) {
  const inCompare = compareSet.has(p.id);
  const inWish = isWishlisted(p.id);
  const href = `./device.html?id=${encodeURIComponent(p.id)}`;
  return `
    <article
      class="product-card"
      data-card-href="${escapeHtml(href)}"
      tabindex="0"
      role="link"
      aria-label="Open ${escapeHtml(p.name)} details"
    >
      <div class="product-card__media">
        <img src="${escapeHtml(sanitizeUrl(p.image))}" alt="${escapeHtml(p.name)}" class="product-card__img" />
        <button
          type="button"
          class="product-card__wish${inWish ? ' product-card__wish--active' : ''}"
          data-card-wishlist="${escapeHtml(p.id)}"
          aria-label="${inWish ? 'Remove from wishlist' : 'Save to wishlist'}"
          title="${inWish ? 'Saved in wishlist' : 'Save to wishlist'}"
        >${inWish ? '♥' : '♡'}</button>
      </div>
      <p class="eyebrow">${escapeHtml(p.categoryLabel)}</p>
      <h3 class="product-card__title">${escapeHtml(p.name)}</h3>
      <p class="body-muted-sm">
        <strong>${escapeHtml(formatInr(p.rate15Day))}</strong> / 15 days · ${escapeHtml(formatInr(p.dailyRate))}/d
      </p>
      <p class="body-muted-sm" style="font-size:12px">Deposit ${escapeHtml(formatInr(p.securityDeposit))} (refundable)</p>
      <div class="product-card__actions">
        <button type="button" class="btn-neon-sm" data-card-cart="${escapeHtml(p.id)}">+ Cart (15d)</button>
        ${
          showCompareBtn
            ? `<button type="button" class="btn-outline-sm${inCompare ? ' btn-outline-sm--active' : ''}" data-card-compare="${escapeHtml(p.id)}">
                ${inCompare ? 'Comparing' : 'Compare'}
              </button>`
            : ''
        }
      </div>
    </article>
  `;
}

function wireProductCardGrid(grid, getCatalogFn, onAfterAction) {
  if (!grid) return;

  grid.addEventListener('click', async (e) => {
    const wishBtn = e.target.closest('[data-card-wishlist]');
    if (wishBtn) {
      e.stopPropagation();
      const prod = getCatalogFn().find((p) => p.id === wishBtn.dataset.cardWishlist);
      if (prod) {
        const saved = await toggleWishlistItem(prod);
        showSiteToast(saved ? `Saved "${prod.name}" to wishlist.` : `Removed "${prod.name}" from wishlist.`);
        onAfterAction?.();
      }
      return;
    }

    const cartBtn = e.target.closest('[data-card-cart]');
    if (cartBtn) {
      e.stopPropagation();
      const prod = getCatalogFn().find((p) => p.id === cartBtn.dataset.cardCart);
      if (prod) {
        addToCart(prod.id, 'rent', DEFAULT_MIN_DAYS);
        showSiteToast(`Added "${prod.name}" (15-day min) to cart.`);
      }
      return;
    }

    const cmpBtn = e.target.closest('[data-card-compare]');
    if (cmpBtn) {
      e.stopPropagation();
      const catalog = getCatalogFn();
      const res = toggleCompareId(cmpBtn.dataset.cardCompare, catalog);
      if (res.categoryConflict) {
        showSiteToast(res.error);
        return;
      }
      onAfterAction?.();
      showSiteToast(
        res.added ? `Added to compare (${res.ids.length}/3).` : 'Removed from comparison.'
      );
      return;
    }

    if (e.target.closest('button, a, input, select')) return;

    const card = e.target.closest('[data-card-href]');
    if (card) {
      window.location.href = card.dataset.cardHref;
    }
  });

  grid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('button, a, input, select')) return;
    const card = e.target.closest('[data-card-href]');
    if (card) {
      e.preventDefault();
      window.location.href = card.dataset.cardHref;
    }
  });
}

// 1. Home Page
function initHomePage() {
  const stepButtons = document.querySelectorAll('[data-how-step]');
  const detailEl = document.getElementById('how-step-detail');
  const countEls = document.querySelectorAll('[data-cat-count]');

  if (countEls.length > 0) {
    const updateCounts = (catalog) => {
      countEls.forEach((el) => {
        const cat = el.dataset.catCount;
        const count = catalog.filter((p) => p.category === cat).length;
        el.textContent = `${count} ${count === 1 ? 'device' : 'devices'}`;
      });
    };
    updateCounts(getProducts(false));
    if (getApiBase()) syncProductsFromBackend().then(updateCounts);
  }

  if (stepButtons.length > 0 && detailEl) {
    const STEP_DETAILS = [
      'Filter laptops, cameras, projectors, and consoles by daily ₹ rate or compare same-category specs side-by-side.',
      'Your rental start date begins automatically upon confirmed delivery. Pick an expected return date (15 days to 6 months).',
      'Receive verified gear, enjoy fair tiered rental rates, and get your security deposit refunded cleanly to your wallet on return.',
    ];
    stepButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.howStep);
        stepButtons.forEach((b) => b.classList.toggle('how-step--active', b === btn));
        detailEl.textContent = STEP_DETAILS[idx] || STEP_DETAILS[0];
      });
    });
  }
}

// 2. Login Page
function initLoginPage() {
  const loginForm = document.getElementById('login-form');
  if (!loginForm) return;

  const emailInput = document.getElementById('login-email');
  const passwordInput = document.getElementById('login-password');
  const togglePasswordBtn = document.getElementById('toggle-password-btn');
  const loginError = document.getElementById('login-error');
  const submitBtn = loginForm.querySelector('button[type="submit"]');
  const forgotForm = document.getElementById('forgot-form');
  const forgotOpenBtn = document.getElementById('forgot-open-btn');
  const backToLoginBtn = document.getElementById('back-to-login-btn');
  const sendResetBtn = document.getElementById('send-reset-btn');
  const resetEmailInput = document.getElementById('reset-email');
  const resetStatus = document.getElementById('reset-status');
  const googleModal = document.getElementById('google-modal');
  const googleOpenBtn = document.getElementById('google-open-btn');
  const googleDemoBtn = document.getElementById('google-demo-btn');
  const googleCancelBtn = document.getElementById('google-cancel-btn');
  const signupForm = document.getElementById('signup-form');
  const signupOpenBtn = document.getElementById('signup-open-btn');
  const backToSignInBtn = document.getElementById('back-to-signin-btn');
  const signupError = document.getElementById('signup-error');
  const cardTitle = document.querySelector('.auth-card__title');
  const cardSubtitle = document.querySelector('.auth-card__subtitle');
  const defaultTitleText = cardTitle ? cardTitle.textContent : 'Welcome Back';
  const defaultSubtitleText = cardSubtitle ? cardSubtitle.textContent : 'Sign in to manage your rentals.';

  const params = new URLSearchParams(window.location.search);
  const nextParam = params.get('next');
  let isSubmitting = false;

  function showAuthMode(mode) {
    loginForm.hidden = mode !== 'login';
    if (forgotForm) forgotForm.hidden = mode !== 'forgot';
    if (signupForm) signupForm.hidden = mode !== 'signup';
    if (signupOpenBtn) signupOpenBtn.hidden = mode === 'signup';
    if (cardTitle) cardTitle.textContent = mode === 'signup' ? 'Create Account' : defaultTitleText;
    if (cardSubtitle) {
      cardSubtitle.textContent =
        mode === 'signup' ? 'Sign up to rent or list tech on rentIT.' : defaultSubtitleText;
    }
  }

  if (params.get('mode') === 'signup' && signupForm) showAuthMode('signup');

  function resolvePostLoginUrl(role) {
    if (nextParam === 'admin' && isAdminRole(role)) return './admin.html';
    if (nextParam === 'account') return './account.html';
    if (nextParam === 'cart') return './cart.html';
    return './index.html';
  }

  togglePasswordBtn?.addEventListener('click', () => {
    if (!passwordInput) return;
    const isHidden = passwordInput.type === 'password';
    passwordInput.type = isHidden ? 'text' : 'password';
    togglePasswordBtn.textContent = isHidden ? 'Hide' : 'Show';
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    const email = emailInput ? emailInput.value.trim() : '';
    const password = passwordInput ? passwordInput.value.trim() : '';
    if (!email || !password) {
      if (loginError) {
        loginError.textContent = 'Enter your email address and password to continue.';
        loginError.hidden = false;
      }
      return;
    }
    if (loginError) loginError.hidden = true;

    if (getApiBase()) {
      isSubmitting = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        const user = res?.user || res;
        if (!user || !user.email) throw new Error('Invalid authentication response from server.');
        saveSession(user.name || 'User', user.email, user.role || 'user', user.wallet_balance);
        updateAuthNavigation();
        window.location.href = resolvePostLoginUrl(user.role);
      } catch (err) {
        if (loginError) {
          loginError.textContent = err.message || 'Invalid credentials.';
          loginError.hidden = false;
        }
      } finally {
        isSubmitting = false;
        if (submitBtn) submitBtn.disabled = false;
      }
      return;
    }

    const rawName = email.split('@')[0].replace(/[._-]/g, ' ');
    const displayName = rawName.replace(/\b\w/g, (c) => c.toUpperCase()) || 'User';
    saveSession(displayName, email, 'user');
    updateAuthNavigation();
    window.location.href = resolvePostLoginUrl('user');
  });

  forgotOpenBtn?.addEventListener('click', () => {
    showAuthMode('forgot');
    if (resetEmailInput && emailInput) resetEmailInput.value = emailInput.value;
  });
  backToLoginBtn?.addEventListener('click', () => {
    showAuthMode('login');
    if (resetStatus) resetStatus.hidden = true;
  });
  signupOpenBtn?.addEventListener('click', () => {
    showAuthMode('signup');
    if (signupError) signupError.hidden = true;
  });
  backToSignInBtn?.addEventListener('click', () => {
    showAuthMode('login');
    if (signupError) signupError.hidden = true;
  });

  if (signupForm) {
    const signupSubmitBtn = signupForm.querySelector('button[type="submit"]');
    signupForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (isSubmitting) return;
      const firstName = document.getElementById('signup-first-name')?.value.trim() || '';
      const lastName = document.getElementById('signup-last-name')?.value.trim() || '';
      const name = `${firstName} ${lastName}`.trim();
      const email = document.getElementById('signup-email')?.value.trim() || '';
      const phone = document.getElementById('signup-phone')?.value.trim() || '';
      const address = document.getElementById('signup-address')?.value.trim() || '';
      const password = document.getElementById('signup-password')?.value || '';

      if (!firstName || !email || !phone || password.length < 8) {
        if (signupError) {
          signupError.textContent = 'Enter your first name, email, phone number, and a password of at least 8 characters.';
          signupError.hidden = false;
        }
        return;
      }
      if (signupError) signupError.hidden = true;

      if (getApiBase()) {
        isSubmitting = true;
        if (signupSubmitBtn) signupSubmitBtn.disabled = true;
        try {
          const res = await apiRequest('/api/register/', {
            method: 'POST',
            body: JSON.stringify({ first_name: firstName, last_name: lastName, name, email, phone, address, password }),
          });
          const user = res?.user || { name: res?.name || name, email: res?.email || email, role: 'user' };
          saveSession(user.name, user.email, user.role || 'user', user.wallet_balance);
          updateAuthNavigation();
          window.location.href = resolvePostLoginUrl(user.role);
        } catch (err) {
          if (signupError) {
            signupError.textContent = err.message || 'Could not create account.';
            signupError.hidden = false;
          }
        } finally {
          isSubmitting = false;
          if (signupSubmitBtn) signupSubmitBtn.disabled = false;
        }
        return;
      }

      saveSession(name, email, 'user');
      updateAuthNavigation();
      window.location.href = './index.html';
    });
  }

  sendResetBtn?.addEventListener('click', async () => {
    const targetEmail = resetEmailInput ? resetEmailInput.value.trim() : '';
    if (getApiBase() && targetEmail) {
      try {
        await apiRequest('/api/forgot-password/', {
          method: 'POST',
          body: JSON.stringify({ email: targetEmail }),
        });
      } catch {
        // Show standard message safely
      }
    }
    if (resetStatus) {
      resetStatus.textContent = `Password reset instructions sent to ${targetEmail || 'your email'}.`;
      resetStatus.hidden = false;
    }
  });

  if (googleOpenBtn && googleModal) {
    googleOpenBtn.addEventListener('click', () => {
      googleModal.hidden = false;
    });
    googleModal.addEventListener('click', (e) => {
      if (e.target === googleModal) googleModal.hidden = true;
    });
  }
  googleCancelBtn?.addEventListener('click', () => {
    if (googleModal) googleModal.hidden = true;
  });
  googleDemoBtn?.addEventListener('click', async () => {
    if (getApiBase()) {
      try {
        const res = await apiRequest('/api/demo-login/', { method: 'POST', body: '{}' });
        const user = res?.user || {};
        saveSession(user.name || 'Demo User', user.email || 'demo.user@rentit.in', user.role || 'user', user.wallet_balance);
        updateAuthNavigation();
        window.location.href = './index.html';
        return;
      } catch {
        // Fallback below
      }
    }
    saveSession('Demo User', 'demo.user@rentit.in', 'user');
    updateAuthNavigation();
    window.location.href = './index.html';
  });
}

// 3. Register Page
function initRegisterPage() {
  const form = document.getElementById('register-form');
  if (!form) return;

  const nameInput = document.getElementById('reg-name');
  const emailInput = document.getElementById('reg-email');
  const phoneInput = document.getElementById('reg-phone');
  const pwInput = document.getElementById('reg-password');
  const confirmInput = document.getElementById('reg-confirm');
  const toggleBtn = document.getElementById('reg-toggle-pw');
  const errorEl = document.getElementById('register-error');
  const submitBtn = form.querySelector('button[type="submit"]');
  let isSubmitting = false;

  toggleBtn?.addEventListener('click', () => {
    if (!pwInput) return;
    const isHidden = pwInput.type === 'password';
    pwInput.type = isHidden ? 'text' : 'password';
    toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (errorEl) errorEl.hidden = true;

    const name = nameInput?.value.trim() || '';
    const email = emailInput?.value.trim() || '';
    const phone = phoneInput?.value.trim() || '';
    const password = pwInput?.value || '';
    const confirm = confirmInput?.value || '';

    const showErr = (msg) => {
      if (errorEl) {
        errorEl.textContent = msg;
        errorEl.hidden = false;
      }
    };

    if (!name || !email || !phone || !password) return showErr('Fill in name, email, phone, and password.');
    if (password.length < 8) return showErr('Password must be at least 8 characters.');
    if (password !== confirm) return showErr('Passwords do not match.');

    if (getApiBase()) {
      isSubmitting = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone, password }),
        });
        const user = res?.user || res || { name, email, role: 'user' };
        saveSession(user.name || name, user.email || email, user.role || 'user', user.wallet_balance);
        updateAuthNavigation();
        window.location.href = './index.html';
      } catch (err) {
        showErr(err.message || 'Could not create account.');
      } finally {
        isSubmitting = false;
        if (submitBtn) submitBtn.disabled = false;
      }
      return;
    }

    saveSession(name, email, 'user');
    updateAuthNavigation();
    window.location.href = './index.html';
  });
}

// 4. Products Catalog Page
function initProductsPage() {
  const grid = document.getElementById('product-grid');
  if (!grid) return;

  let catalog = getProducts(false);
  const params = new URLSearchParams(window.location.search);
  const rawCat = params.get('cat') || 'all';
  let activeCat = rawCat === 'all' || Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, rawCat) ? rawCat : 'all';
  let priceRange = 'all';
  let sortBy = 'featured';
  let searchQuery = params.get('q') || '';

  const searchInput = document.getElementById('product-search');
  if (searchInput && searchQuery) searchInput.value = searchQuery;
  if (searchInput && params.get('focus') === 'search') searchInput.focus();

  const filterPopover = document.querySelector('.filter-popover');
  const filtersToggleBtn = document.getElementById('filters-toggle-btn');
  const filtersDropdown = document.getElementById('filters-dropdown');
  const filtersDoneBtn = document.getElementById('filters-done-btn');
  const dropdownResetBtn = document.getElementById('dropdown-reset-btn');
  const activeBadge = document.getElementById('active-filter-badge');
  const resetBtn = document.getElementById('reset-filters-btn');
  const countEl = document.getElementById('results-count');
  const sortButtons = document.querySelectorAll('#sort-options .filter-option-btn');
  const catButtons = document.querySelectorAll('#category-filters .filter-cat-btn');
  const priceButtons = document.querySelectorAll('#price-filters .filter-option-btn');

  const PRICE_RANGES = {
    low: (rate) => rate <= 150,
    mid: (rate) => rate > 150 && rate <= 300,
    high: (rate) => rate > 300,
    '1000-2500': (rate) => rate >= 1000 && rate <= 2500,
    '2500-3500': (rate) => rate > 2500 && rate <= 3500,
    '3500-plus': (rate) => rate > 3500,
  };

  const SORT_COMPARATORS = {
    'price-asc': (a, b) => a.dailyRate - b.dailyRate,
    'price-desc': (a, b) => b.dailyRate - a.dailyRate,
    'name-asc': (a, b) => a.name.localeCompare(b.name),
  };

  function setDropdownOpen(open) {
    if (!filtersDropdown || !filtersToggleBtn) return;
    filtersDropdown.hidden = !open;
    filtersToggleBtn.setAttribute('aria-expanded', String(open));
  }

  function renderProducts() {
    const q = searchQuery.trim().toLowerCase();
    const matchesPrice = PRICE_RANGES[priceRange];
    const list = catalog.filter((p) => {
      if (activeCat !== 'all' && p.category !== activeCat) return false;
      if (matchesPrice && !matchesPrice(p.dailyRate)) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.categoryLabel.toLowerCase().includes(q) && !p.shortSpec.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (SORT_COMPARATORS[sortBy]) list.sort(SORT_COMPARATORS[sortBy]);

    sortButtons.forEach((btn) => btn.classList.toggle('filter-option-btn--active', btn.dataset.sort === sortBy));
    catButtons.forEach((btn) => btn.classList.toggle('filter-cat-btn--active', btn.dataset.cat === activeCat));
    priceButtons.forEach((btn) => btn.classList.toggle('filter-option-btn--active', btn.dataset.price === priceRange));

    const dropdownFilterCount = (priceRange !== 'all' ? 1 : 0) + (sortBy !== 'featured' ? 1 : 0);
    if (activeBadge) {
      activeBadge.textContent = String(dropdownFilterCount);
      activeBadge.hidden = dropdownFilterCount === 0;
    }
    filtersToggleBtn?.classList.toggle('filter-trigger-btn--active', dropdownFilterCount > 0);
    if (resetBtn) resetBtn.hidden = dropdownFilterCount === 0 && activeCat === 'all' && !q;
    if (countEl) countEl.textContent = `${list.length} ${list.length === 1 ? 'result' : 'results'}`;

    if (list.length === 0) {
      grid.innerHTML = '<div class="surface-card"><p class="body-muted">No matching devices found.</p></div>';
      return;
    }

    const compareSet = new Set(getCompareIds());
    grid.innerHTML = list.map((p) => renderProductCardHtml(p, { compareSet })).join('');
    grid.querySelectorAll('.product-card__img').forEach((img) => attachImgFallback(img));
  }

  wireProductCardGrid(grid, () => catalog, renderProducts);

  function resetAllFilters() {
    activeCat = 'all';
    priceRange = 'all';
    sortBy = 'featured';
    searchQuery = '';
    if (searchInput) searchInput.value = '';
    renderProducts();
  }

  if (filtersToggleBtn && filtersDropdown) {
    filtersToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setDropdownOpen(filtersDropdown.hidden);
    });
    document.addEventListener('click', (e) => {
      if (!filtersDropdown.hidden && filterPopover && !filterPopover.contains(e.target)) setDropdownOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !filtersDropdown.hidden) setDropdownOpen(false);
    });
  }
  filtersDoneBtn?.addEventListener('click', () => setDropdownOpen(false));
  sortButtons.forEach((btn) => btn.addEventListener('click', () => { sortBy = btn.dataset.sort || 'featured'; renderProducts(); }));
  catButtons.forEach((btn) => btn.addEventListener('click', () => { activeCat = btn.dataset.cat || 'all'; renderProducts(); }));
  priceButtons.forEach((btn) => btn.addEventListener('click', () => { priceRange = btn.dataset.price || 'all'; renderProducts(); }));
  searchInput?.addEventListener('input', () => { searchQuery = searchInput.value; renderProducts(); });
  resetBtn?.addEventListener('click', resetAllFilters);
  dropdownResetBtn?.addEventListener('click', resetAllFilters);

  renderProducts();
  if (getApiBase()) {
    syncProductsFromBackend().then((fresh) => {
      catalog = fresh;
      renderProducts();
    });
  }
}

// 5. Device Details Page (End-Date Calendar, Pricing Breakdown, Gallery, Actions)
function initDevicePage() {
  const titleEl = document.getElementById('device-title');
  if (!titleEl) return;

  let currentProduct = null;
  let catalog = getProducts(false);
  const msgEl = document.getElementById('device-action-msg');
  const errEl = document.getElementById('device-action-err');
  const deliveryStartEl = document.getElementById('device-delivery-start');
  const endDateInput = document.getElementById('device-end-date');
  const durationNoteEl = document.getElementById('device-duration-note');
  const estDaysEl = document.getElementById('device-est-days');
  const estRentalEl = document.getElementById('device-est-rental');
  const depositEl = document.getElementById('device-deposit');
  const estTotalEl = document.getElementById('device-est-total');
  const compareBtn = document.getElementById('compare-device-btn');

  const estDeliveryIso = getEstimatedDeliveryDateStr();
  if (deliveryStartEl) {
    deliveryStartEl.textContent = `Starts on confirmed delivery (est. ${estDeliveryIso})`;
  }
  if (endDateInput) {
    endDateInput.min = addDaysToIso(estDeliveryIso, DEFAULT_MIN_DAYS);
    endDateInput.max = addDaysToIso(estDeliveryIso, DEFAULT_MAX_DAYS);
    if (!endDateInput.value) endDateInput.value = endDateInput.min;
  }

  function showMsg(text, isError = false, includeSignInLink = false) {
    if (msgEl) msgEl.hidden = true;
    if (errEl) errEl.hidden = true;
    const target = isError ? errEl : msgEl;
    if (!target) return;
    target.textContent = text;
    if (includeSignInLink && !getSession()) {
      const a = document.createElement('a');
      a.href = './login.html';
      a.style.textDecoration = 'underline';
      a.textContent = ' Sign in to continue';
      target.appendChild(a);
    }
    target.hidden = false;
  }

  function getSelectedRentalDays() {
    if (!endDateInput?.value) return DEFAULT_MIN_DAYS;
    const diff = diffDaysBetweenIso(estDeliveryIso, endDateInput.value);
    return Math.max(DEFAULT_MIN_DAYS, Math.min(DEFAULT_MAX_DAYS, diff));
  }

  function validateEndDateAndUpdateQuote() {
    if (!currentProduct || !endDateInput) return { valid: true, days: DEFAULT_MIN_DAYS };
    const rawDiff = diffDaysBetweenIso(estDeliveryIso, endDateInput.value);
    let valid = true;
    let warn = '';
    if (rawDiff < DEFAULT_MIN_DAYS) {
      valid = false;
      warn = `Minimum rental duration is ${DEFAULT_MIN_DAYS} days from delivery (${endDateInput.min}).`;
    } else if (rawDiff > DEFAULT_MAX_DAYS) {
      valid = false;
      warn = `Maximum rental duration is 6 months (${DEFAULT_MAX_DAYS} days) from delivery (${endDateInput.max}).`;
    }

    const days = valid ? rawDiff : DEFAULT_MIN_DAYS;
    const quote = calculateRentalQuote(currentProduct, days, 'delivery');
    if (estDaysEl) estDaysEl.textContent = String(quote.days);
    if (estRentalEl) estRentalEl.textContent = formatInr(quote.rentalCharge);
    if (depositEl) depositEl.textContent = formatInr(quote.securityDeposit);
    if (estTotalEl) estTotalEl.textContent = formatInr(quote.totalPayable);
    if (durationNoteEl) {
      durationNoteEl.textContent = valid
        ? `Expected return: ${endDateInput.value} (${quote.days} days)`
        : warn;
      durationNoteEl.style.color = valid ? '#475c50' : '#8f2323';
    }
    return { valid, days, quote, warn };
  }

  endDateInput?.addEventListener('change', validateEndDateAndUpdateQuote);

  document.getElementById('add-to-cart-btn')?.addEventListener('click', () => {
    if (!currentProduct) return;
    const res = validateEndDateAndUpdateQuote();
    if (!res.valid) return showMsg(res.warn, true);
    addToCart(currentProduct.id, 'rent', res.days, { endDate: endDateInput?.value });
    showMsg(`Added ${currentProduct.name} (${res.days} days, returns ${endDateInput?.value}) to cart.`);
    showSiteToast(`Added "${currentProduct.name}" to cart.`);
  });

  compareBtn?.addEventListener('click', () => {
    if (!currentProduct) return;
    const res = toggleCompareId(currentProduct.id, catalog);
    if (res.categoryConflict) {
      showMsg(res.error, true);
      return;
    }
    compareBtn.textContent = res.added ? 'In Compare ✓' : '+ Compare';
    compareBtn.classList.toggle('btn-outline-sm--active', res.added);
    showMsg(
      res.added
        ? `${currentProduct.name} added to Compare (${res.ids.length}/3). Open Compare in the menu.`
        : `${currentProduct.name} removed from Compare.`
    );
  });

  let bookingInFlight = false;

  document.getElementById('buy-now-btn')?.addEventListener('click', async () => {
    if (!currentProduct || bookingInFlight) return;
    if (getApiBase()) {
      if (!getSession()) return showMsg('Please sign in to purchase this device.', true, true);
      bookingInFlight = true;
      try {
        const order = await apiRequest('/api/orders/', {
          method: 'POST',
          body: JSON.stringify({ device: currentProduct.id, order_type: 'SALE', handoff: 'delivery' }),
        });
        await syncProductsFromBackend();
        showMsg(`Purchase order #${order.order_id} placed for ${currentProduct.name} (${formatInr(currentProduct.buyPrice)}).`);
        return;
      } catch (err) {
        return showMsg(err.message || 'Could not place purchase order.', true, err.status === 401);
      } finally {
        bookingInFlight = false;
      }
    }
    if (!getSession()) return showMsg('Please sign in to purchase this device.', true, true);
    recordAccountActivity('orders', {
      id: currentProduct.id,
      name: currentProduct.name,
      price: formatInr(currentProduct.buyPrice),
      status: 'Confirmed',
      status_code: 'CONFIRMED',
    });
    showMsg(`Purchase order placed for ${currentProduct.name} (${formatInr(currentProduct.buyPrice)}).`, false, true);
  });

  document.getElementById('make-offer-btn')?.addEventListener('click', async () => {
    if (!currentProduct) return;
    const saved = await toggleWishlistItem(currentProduct);
    showMsg(
      saved
        ? `Saved ${currentProduct.name} to your wishlist.`
        : `Removed ${currentProduct.name} from your wishlist.`,
      false,
      true
    );
  });

  // Unified Chat & Negotiation Navigation (opens inside My Account -> Messages)
  const chatBtn = document.getElementById('chat-owner-btn');
  const negotiateBtn = document.getElementById('negotiate-btn');

  async function openUnifiedConversation(negotiateMode = false) {
    if (!currentProduct) return;
    if (!getSession()) {
      showMsg(
        negotiateMode
          ? 'Please sign in to negotiate the rental price inside chat.'
          : 'Please sign in to chat with the owner.',
        true,
        true
      );
      return;
    }
    const ownSess = getSession();
    if (
      ownSess &&
      ((currentProduct.ownerEmail && ownSess.email && ownSess.email.toLowerCase() === currentProduct.ownerEmail.toLowerCase()) ||
        (currentProduct.ownerId && ownSess.user_id && Number(ownSess.user_id) === Number(currentProduct.ownerId)))
    ) {
      showMsg('You cannot chat or negotiate on your own listing.', true, false);
      return;
    }
    if (!getApiBase()) {
      window.location.href = `./account.html?tab=messages${negotiateMode ? '&negotiate=1' : ''}`;
      return;
    }
    try {
      const conv = await apiRequest('/api/chat/start', {
        method: 'POST',
        body: JSON.stringify({ device: currentProduct.id }),
      });
      const qs = new URLSearchParams({
        tab: 'messages',
        conv: String(conv.conversation_id || ''),
      });
      if (negotiateMode) qs.set('negotiate', '1');
      window.location.href = `./account.html?${qs.toString()}`;
    } catch (err) {
      showMsg(err.message || 'Could not open conversation.', true, err.status === 401);
    }
  }

  chatBtn?.addEventListener('click', () => openUnifiedConversation(false));
  negotiateBtn?.addEventListener('click', () => openUnifiedConversation(true));

  function renderDevice(freshCatalog) {
    catalog = freshCatalog;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const product = catalog.find((p) => p.id === id) || catalog[0];
    currentProduct = product || null;

    if (!product) {
      document.title = 'No devices available — rentIT';
      titleEl.textContent = 'No devices available';
      return;
    }

    document.title = `${product.name} — rentIT`;
    document.getElementById('device-breadcrumb').textContent = `← ${product.categoryLabel} / DEVICE DETAILS`;
    titleEl.textContent = product.name;
    document.getElementById('device-subtitle').textContent = `${product.shortSpec} · Listed by ${product.owner} · ${product.location}`;
    document.getElementById('device-condition').textContent = product.condition;
    const ageBadge = document.getElementById('device-age-badge');
    if (ageBadge) ageBadge.textContent = `${product.ageMonths} mo old`;
    document.getElementById('device-daily').textContent = `${formatInr(product.dailyRate)} / day`;
    const tierEl = document.getElementById('device-tier-summary');
    if (tierEl) tierEl.textContent = `${formatInr(product.rate15Day)} (15d) · ${formatInr(product.monthlyRate)} (30d)`;
    document.getElementById('device-buy').textContent = formatInr(product.buyPrice);
    document.getElementById('device-notes').textContent = product.notes;
    document.getElementById('device-owner').textContent = `${product.owner} · ${product.rating}`;
    document.getElementById('device-location').textContent = product.location;

    const mainImg = document.getElementById('device-main-img');
    mainImg.src = sanitizeUrl(product.image);
    mainImg.alt = product.name;
    attachImgFallback(mainImg);
    validateEndDateAndUpdateQuote();

    const sess = getSession();
    const isOwn = Boolean(
      sess &&
        ((product.ownerEmail && sess.email && sess.email.toLowerCase() === product.ownerEmail.toLowerCase()) ||
          (product.ownerId && sess.user_id && Number(sess.user_id) === Number(product.ownerId)))
    );
    const renterBox = document.getElementById('device-renter-actions');
    const ownerBox = document.getElementById('device-owner-controls');
    if (renterBox) renterBox.hidden = isOwn;
    if (ownerBox) ownerBox.hidden = !isOwn;
    ['buy-now-btn', 'add-to-cart-btn', 'request-rental-btn', 'negotiate-btn', 'make-offer-btn', 'chat-owner-btn'].forEach((btnId) => {
      const el = document.getElementById(btnId);
      if (el) el.hidden = isOwn;
    });
    if (isOwn) {
      showMsg('This is your own listing. Renter booking and messaging controls are disabled.', false, false);
    }

    if (compareBtn) {
      const isCmp = getCompareIds().includes(product.id);
      compareBtn.textContent = isCmp ? 'In Compare ✓' : '+ Compare';
      compareBtn.classList.toggle('btn-outline-sm--active', isCmp);
    }

    const specsEl = document.getElementById('device-specs');
    const detailPairs = Object.entries(product.specDetails || {}).map(([k, v]) => [
      k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      v,
    ]);
    const displaySpecs = detailPairs.length ? detailPairs : product.specs || [];
    specsEl.innerHTML = displaySpecs
      .map(([label, val]) => `<div class="kv-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(val)}</strong></div>`)
      .join('');

    const thumbsEl = document.getElementById('device-thumbs');
    const gallery = (product.gallery && product.gallery.length ? product.gallery : [product.image])
      .map((src) => sanitizeUrl(src, ''))
      .filter(Boolean);

    if (gallery.length > 1) {
      thumbsEl.hidden = false;
      thumbsEl.innerHTML = gallery
        .map(
          (img, i) => `
          <button type="button" class="gallery-thumb${i === 0 ? ' gallery-thumb--active' : ''}" data-src="${escapeHtml(img)}">
            <img src="${escapeHtml(img)}" alt="${escapeHtml(product.name)} angle ${i + 1}" />
          </button>
        `
        )
        .join('');
      thumbsEl.querySelectorAll('.gallery-thumb img').forEach((im) => attachImgFallback(im));
      thumbsEl.querySelectorAll('.gallery-thumb').forEach((btn) => {
        btn.addEventListener('click', () => {
          mainImg.src = sanitizeUrl(btn.dataset.src);
          thumbsEl.querySelectorAll('.gallery-thumb').forEach((b) => b.classList.remove('gallery-thumb--active'));
          btn.classList.add('gallery-thumb--active');
        });
      });
    } else {
      thumbsEl.hidden = true;
    }

    const relSection = document.getElementById('related-devices-section');
    const relGrid = document.getElementById('related-devices-grid');
    if (relSection && relGrid) {
      const related = catalog
        .filter((p) => p.id !== product.id && p.category === product.category)
        .slice(0, 3);
      if (related.length > 0) {
        relSection.hidden = false;
        const cmpSet = new Set(getCompareIds());
        relGrid.innerHTML = related.map((p) => renderProductCardHtml(p, { compareSet: cmpSet })).join('');
        relGrid.querySelectorAll('.product-card__img').forEach((img) => attachImgFallback(img));
      } else {
        relSection.hidden = true;
      }
    }
  }

  wireProductCardGrid(document.getElementById('related-devices-grid'), () => catalog, () => renderDevice(catalog));

  renderDevice(catalog);
  if (getApiBase()) syncProductsFromBackend().then(renderDevice);
}

// 6. List / Sell a Device Page (Mandatory >=3 Angle Photos + Fair Pricing Assistant + Category Specs)
function initListDevicePage() {
  const form = document.getElementById('list-device-form');
  if (!form) return;

  const catSelect = document.getElementById('list-category');
  const origInput = document.getElementById('list-original-price');
  const condSelect = document.getElementById('list-condition');
  const ageInput = document.getElementById('list-age');
  const dailyInput = document.getElementById('list-daily');
  const specsWrap = document.getElementById('list-category-specs');
  const uploadGrid = document.getElementById('list-upload-grid');
  const extraInput = document.getElementById('list-extra-photos');
  const photoCountEl = document.getElementById('list-photo-count');
  const warningEl = document.getElementById('list-pricing-warning');
  const errEl = document.getElementById('list-device-error');
  const successEl = document.getElementById('list-device-success');
  const submitBtn = form.querySelector('button[type="submit"]');
  let isSubmitting = false;

  const REQUIRED_SLOTS = [
    { key: 'front', title: '1. Front view *', hint: 'Clear full front photo in good light' },
    { key: 'back', title: '2. Back / rear view *', hint: 'Rear panel, serial/vents & hinges' },
    { key: 'detail', title: '3. Sides, ports & accessories *', hint: 'Ports, charger, box or wear close-up' },
  ];

  // Stores { url, file, name, slotKey }
  let selectedPhotos = [null, null, null];
  const extraPhotos = [];

  function readFileAsImageDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        reject(new Error(`"${file?.name || 'File'}" must be JPG, PNG, or WEBP.`));
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        reject(new Error(`"${file.name}" exceeds the 5 MB file size limit.`));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
      reader.readAsDataURL(file);
    });
  }

  function allUploadedPhotos() {
    return [...selectedPhotos.filter(Boolean), ...extraPhotos];
  }

  function renderUploadSlots() {
    if (!uploadGrid) return;
    const totalCount = allUploadedPhotos().length;
    if (photoCountEl) {
      photoCountEl.textContent = `${totalCount} / 3 required photos selected${totalCount >= 3 ? ' ✓' : ''}`;
      photoCountEl.style.color = totalCount >= 3 ? '#1f472e' : '#475c50';
    }

    const slotHtml = REQUIRED_SLOTS.map((slot, idx) => {
      const entry = selectedPhotos[idx];
      return `
        <div class="upload-slot${entry ? ' upload-slot--filled' : ''}">
          <span class="form-label">${escapeHtml(slot.title)}</span>
          <div class="upload-slot__media">
            ${
              entry
                ? `<img src="${escapeHtml(entry.previewUrl)}" alt="${escapeHtml(slot.title)}" class="upload-slot__img" />`
                : `<span class="upload-slot__placeholder">${escapeHtml(slot.hint)}</span>`
            }
          </div>
          <div class="upload-slot__actions">
            <label class="btn-outline-sm" style="cursor:pointer;flex:1;text-align:center">
              ${entry ? 'Replace' : 'Upload'}
              <input type="file" accept="image/jpeg,image/png,image/webp" data-slot-upload="${idx}" hidden />
            </label>
            ${
              entry
                ? `<button type="button" class="btn-outline-sm" data-slot-remove="${idx}">Remove</button>`
                : ''
            }
          </div>
        </div>
      `;
    }).join('');

    const extraHtml = extraPhotos
      .map(
        (entry, i) => `
        <div class="upload-slot upload-slot--filled">
          <span class="form-label">Extra angle #${i + 4}</span>
          <div class="upload-slot__media">
            <img src="${escapeHtml(entry.previewUrl)}" alt="Extra angle ${i + 4}" class="upload-slot__img" />
          </div>
          <div class="upload-slot__actions">
            <button type="button" class="btn-outline-sm" data-extra-remove="${i}">Remove</button>
          </div>
        </div>
      `
      )
      .join('');

    uploadGrid.innerHTML = slotHtml + extraHtml;
  }

  uploadGrid?.addEventListener('change', async (e) => {
    const inp = e.target.closest('[data-slot-upload]');
    if (!inp) return;
    const idx = Number(inp.dataset.slotUpload);
    const file = inp.files?.[0];
    if (!file) return;
    if (errEl) errEl.hidden = true;
    try {
      const previewUrl = await readFileAsImageDataUrl(file);
      selectedPhotos[idx] = { file, previewUrl, name: file.name };
      renderUploadSlots();
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      }
      inp.value = '';
    }
  });

  uploadGrid?.addEventListener('click', (e) => {
    const rmSlot = e.target.closest('[data-slot-remove]');
    if (rmSlot) {
      selectedPhotos[Number(rmSlot.dataset.slotRemove)] = null;
      renderUploadSlots();
      return;
    }
    const rmExtra = e.target.closest('[data-extra-remove]');
    if (rmExtra) {
      extraPhotos.splice(Number(rmExtra.dataset.extraRemove), 1);
      renderUploadSlots();
    }
  });

  extraInput?.addEventListener('change', async () => {
    const files = Array.from(extraInput.files || []);
    extraInput.value = '';
    if (errEl) errEl.hidden = true;
    for (const file of files) {
      if (allUploadedPhotos().length >= 6) break;
      try {
        const previewUrl = await readFileAsImageDataUrl(file);
        const emptySlotIdx = selectedPhotos.findIndex((x) => !x);
        if (emptySlotIdx >= 0) {
          selectedPhotos[emptySlotIdx] = { file, previewUrl, name: file.name };
        } else {
          extraPhotos.push({ file, previewUrl, name: file.name });
        }
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message;
          errEl.hidden = false;
        }
      }
    }
    renderUploadSlots();
  });

  function renderCategorySpecFields() {
    if (!specsWrap) return;
    const cat = normalizeCategory(catSelect?.value);
    const fields = CATEGORY_COMPARE_SCHEMA[cat] || [];
    specsWrap.innerHTML = fields
      .map(
        ([key, label]) => `
        <div class="form-field">
          <label class="form-label" for="spec-${escapeHtml(key)}">${escapeHtml(label)}</label>
          <input id="spec-${escapeHtml(key)}" data-spec-key="${escapeHtml(key)}" type="text" class="form-input" placeholder="${escapeHtml(label)}" />
        </div>
      `
      )
      .join('');
  }

  let lastRecommended = null;
  function updatePricingRecommendation(autofillDaily = false) {
    const marketValue = Number(origInput?.value || 45000);
    const category = catSelect?.value || 'laptops';
    const condition = condSelect?.value || 'Very good condition';
    const ageMonths = Number(ageInput?.value || 6);
    const proposed = dailyInput?.value !== '' ? Number(dailyInput?.value) : null;

    const rec = calculateRecommendedPricing({
      marketValue: marketValue > 0 ? marketValue : 45000,
      category,
      condition,
      ageMonths,
      proposedDailyRate: proposed,
    });
    lastRecommended = rec;

    if (autofillDaily && dailyInput && !dailyInput.value) {
      dailyInput.value = String(rec.recommendedDaily);
    }

    document.getElementById('rec-value').textContent = formatInr(rec.estimatedValue);
    document.getElementById('rec-daily').textContent = `${formatInr(rec.recommendedDaily)} / day`;
    document.getElementById('rec-15day').textContent = formatInr(rec.recommended15Day);
    document.getElementById('rec-monthly').textContent = formatInr(rec.recommendedMonthly);
    document.getElementById('rec-deposit').textContent = formatInr(rec.securityDeposit);
    document.getElementById('rec-max').textContent = `${formatInr(rec.maxAllowedDaily)} / day`;

    const activeDaily = Number(dailyInput?.value || rec.recommendedDaily);
    const q15 = calculateRentalQuote({ dailyRate: activeDaily, buyPrice: marketValue, category, condition, ageMonths }, 15);
    const q30 = calculateRentalQuote({ dailyRate: activeDaily, buyPrice: marketValue, category, condition, ageMonths }, 30);
    document.getElementById('est-15day').textContent = formatInr(q15.rentalCharge);
    document.getElementById('est-30day').textContent = formatInr(q30.rentalCharge);

    if (warningEl) {
      if (rec.warning) {
        warningEl.textContent = rec.warning;
        warningEl.className = `status-banner ${rec.isUnreasonable ? 'status-banner--error' : 'status-banner--warning'}`;
        warningEl.hidden = false;
      } else {
        warningEl.hidden = true;
      }
    }
  }

  document.getElementById('apply-rec-price-btn')?.addEventListener('click', () => {
    if (lastRecommended && dailyInput) {
      dailyInput.value = String(lastRecommended.recommendedDaily);
      updatePricingRecommendation(false);
    }
  });

  catSelect?.addEventListener('change', () => {
    renderCategorySpecFields();
    updatePricingRecommendation(false);
  });
  [origInput, condSelect, ageInput, dailyInput].forEach((el) => {
    el?.addEventListener('input', () => updatePricingRecommendation(false));
  });

  renderCategorySpecFields();
  renderUploadSlots();
  updatePricingRecommendation(false);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (errEl) errEl.hidden = true;
    if (successEl) successEl.hidden = true;

    const showErr = (msg) => {
      if (errEl) {
        errEl.textContent = msg;
        errEl.hidden = false;
      }
    };

    const name = document.getElementById('list-name').value.trim();
    const category = catSelect.value;
    const originalPrice = Number(origInput.value || 0);
    const buyPrice = Number(document.getElementById('list-buy').value || originalPrice);
    const condition = condSelect.value;
    const ageMonths = Number(ageInput.value || 0);
    const dailyRate = Number(dailyInput.value);
    const location = document.getElementById('list-location').value.trim() || 'India';
    const shortSpec = document.getElementById('list-short-spec').value.trim();
    const notes = document.getElementById('list-notes').value.trim();

    if (!name) return showErr('Enter a device name.');
    if (!Number.isFinite(originalPrice) || originalPrice < 1000) {
      return showErr('Enter the original purchase or market value (at least ₹1,000) so fair pricing can be verified.');
    }
    if (!Number.isFinite(dailyRate) || dailyRate < 25) {
      return showErr('Enter a proposed daily rental rate of at least ₹25.');
    }

    const pricingCheck = calculateRecommendedPricing({
      marketValue: originalPrice,
      category,
      condition,
      ageMonths,
      proposedDailyRate: dailyRate,
    });
    if (pricingCheck.isUnreasonable) {
      return showErr(pricingCheck.warning);
    }

    const photos = allUploadedPhotos();
    if (photos.length < 3 || selectedPhotos.some((x) => !x)) {
      return showErr('Upload all 3 required angles (Front view, Back view, and Sides/Ports/Accessories) before publishing.');
    }

    const specDetails = {};
    const specs = [];
    document.querySelectorAll('#list-category-specs [data-spec-key]').forEach((inp) => {
      const val = inp.value.trim();
      if (val) {
        specDetails[inp.dataset.specKey] = val;
        const label = inp.previousElementSibling?.textContent || inp.dataset.specKey;
        specs.push([label, val]);
      }
    });

    const session = getSession();
    if (getApiBase() && !session) {
      return showErr('Please sign in first to upload images and publish your listing.');
    }

    isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      let galleryUrls = photos.map((p) => p.previewUrl);

      if (getApiBase()) {
        const fd = new FormData();
        photos.forEach((p) => fd.append('images', p.file));
        const upRes = await apiRequest('/api/uploads/device-images', {
          method: 'POST',
          body: fd,
        });
        if (!upRes || !Array.isArray(upRes.urls) || upRes.urls.length < 3) {
          throw new Error('Failed to upload product photos to the server.');
        }
        galleryUrls = upRes.urls;
      }

      const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`;
      const product = normalizeProduct({
        id: slug,
        name,
        category,
        dailyRate,
        originalPrice,
        buyPrice,
        ageMonths,
        securityDeposit: pricingCheck.securityDeposit,
        condition,
        shortSpec: shortSpec || CATEGORY_LABELS[normalizeCategory(category)],
        owner: session ? session.name : 'Community Member',
        rating: '5.0 (New)',
        location,
        image: galleryUrls[0],
        gallery: galleryUrls,
        specDetails,
        specs: specs.length ? specs : [['Condition', condition], ['Age', `${ageMonths} months`]],
        notes: notes || 'Includes charger and basic accessories.',
        published: true,
      });

      if (!product) throw new Error('Please verify all product listing inputs.');

      if (getApiBase()) {
        await apiRequest('/api/products', {
          method: 'POST',
          body: JSON.stringify(product),
        });
      }

      const catalog = getProducts(true);
      catalog.unshift(product);
      safeStorageSet(PRODUCTS_KEY, catalog);
      recordAccountActivity('listings', {
        id: product.id,
        name: product.name,
        price: `${formatInr(product.dailyRate)} / day`,
        status: 'Live listing',
      });

      if (successEl) {
        successEl.innerHTML = `"${escapeHtml(product.name)}" is live with ${galleryUrls.length} uploaded photos. <a href="./device.html?id=${encodeURIComponent(product.id)}" style="text-decoration: underline">View listing</a>`;
        successEl.hidden = false;
      }
      form.reset();
      selectedPhotos = [null, null, null];
      extraPhotos.length = 0;
      renderUploadSlots();
      updatePricingRecommendation(false);
    } catch (err) {
      showErr(err.message || 'Could not publish device.');
    } finally {
      isSubmitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

// 7. Compare Devices Page (Category-restricted, compact object-fit:contain, remove button, mobile responsive)
function initComparePage() {
  const thead = document.getElementById('compare-thead');
  const tbody = document.getElementById('compare-tbody');
  const tableWrap = document.getElementById('compare-table-wrap');
  const mobileWrap = document.getElementById('compare-mobile-cards');
  const emptyEl = document.getElementById('compare-empty');
  const noticeEl = document.getElementById('compare-notice');
  const catSelect = document.getElementById('cmp-category-select');
  if (!thead || !tbody) return;

  let catalog = getProducts(false);
  const selectors = [
    document.getElementById('cmp-slot-0'),
    document.getElementById('cmp-slot-1'),
    document.getElementById('cmp-slot-2'),
  ];

  const params = new URLSearchParams(window.location.search);
  const queryIds = (params.get('ids') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 3);
  const initialIds = queryIds.length > 0 ? queryIds : getCompareIds();

  let activeCategory = 'laptops';
  const firstFound = initialIds.map((id) => catalog.find((p) => p.id === id)).find(Boolean);
  if (firstFound) activeCategory = firstFound.category;
  else if (params.get('category') && CATEGORY_LABELS[params.get('category')]) activeCategory = params.get('category');

  let selectedIds = initialIds.filter((id) => {
    const dev = catalog.find((p) => p.id === id);
    return dev && dev.category === activeCategory;
  });

  if (initialIds.some((id) => {
    const dev = catalog.find((p) => p.id === id);
    return dev && dev.category !== activeCategory;
  })) {
    if (noticeEl) {
      noticeEl.textContent = `Filtered comparison to ${CATEGORY_LABELS[activeCategory]}. Only devices in the same category can be compared.`;
      noticeEl.hidden = false;
    }
  }

  if (selectedIds.length === 0 && queryIds.length === 0 && getCompareIds().length === 0) {
    const sameCat = catalog.filter((p) => p.category === activeCategory);
    if (sameCat.length >= 2) selectedIds = [sameCat[0].id, sameCat[1].id, ''];
  }
  while (selectedIds.length < 3) selectedIds.push('');

  function populateSelectors() {
    if (catSelect) catSelect.value = activeCategory;
    const catDevices = catalog.filter((p) => p.category === activeCategory);
    selectors.forEach((sel, idx) => {
      if (!sel) return;
      sel.innerHTML =
        `<option value="">— Select ${escapeHtml(CATEGORY_LABELS[activeCategory].toLowerCase())} —</option>` +
        catDevices
          .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(formatInr(p.rate15Day))}/15d)</option>`)
          .join('');
      sel.value = selectedIds[idx] || '';
    });
  }

  function removeComparedId(idToRemove) {
    selectedIds = selectedIds.map((id) => (id === idToRemove ? '' : id)).filter(Boolean);
    safeStorageSet(COMPARE_KEY, selectedIds);
    while (selectedIds.length < 3) selectedIds.push('');
    populateSelectors();
    renderComparison();
  }

  async function renderComparison() {
    const seen = new Set();
    let active = selectedIds
      .filter((id) => {
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((id) => catalog.find((p) => p.id === id && p.category === activeCategory))
      .filter(Boolean);

    if (getApiBase() && active.length > 0) {
      try {
        const res = await apiRequest(`/api/compare?ids=${encodeURIComponent(active.map((p) => p.id).join(','))}`, { method: 'GET' });
        if (res && Array.isArray(res.devices)) {
          active = res.devices.map(normalizeProduct).filter(Boolean);
        }
      } catch (err) {
        if (noticeEl) {
          noticeEl.textContent = err.message || 'Category comparison restriction triggered.';
          noticeEl.hidden = false;
        }
      }
    }

    if (active.length === 0) {
      if (emptyEl) emptyEl.hidden = false;
      if (tableWrap) tableWrap.hidden = true;
      if (mobileWrap) mobileWrap.innerHTML = '';
      thead.innerHTML = '';
      tbody.innerHTML = '';
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (tableWrap) tableWrap.hidden = false;

    const lowest15 = Math.min(...active.map((p) => p.rate15Day));
    const schemaFields = CATEGORY_COMPARE_SCHEMA[activeCategory] || [];

    thead.innerHTML = `
      <tr>
        <th>Device</th>
        ${active
          .map(
            (p) => `
            <th>
              <div class="compare-device-head">
                <div class="compare-device-head__top">
                  <span class="eyebrow">${escapeHtml(p.categoryLabel)}</span>
                  <button type="button" class="btn-outline-sm" data-cmp-remove="${escapeHtml(p.id)}" aria-label="Remove ${escapeHtml(p.name)}">Remove</button>
                </div>
                <a href="./device.html?id=${encodeURIComponent(p.id)}" class="compare-device-head__media">
                  <img src="${escapeHtml(sanitizeUrl(p.image))}" alt="${escapeHtml(p.name)}" class="compare-device-head__img" />
                </a>
                <a href="./device.html?id=${encodeURIComponent(p.id)}" style="font-weight:700;font-size:15px">${escapeHtml(p.name)}</a>
                <button type="button" class="btn-neon-sm" data-cmp-cart="${escapeHtml(p.id)}">+ Add to Cart (15d)</button>
              </div>
            </th>
          `
          )
          .join('')}
      </tr>
    `;

    const rows = [
      [
        '15-day rental',
        (p) =>
          `<strong>${escapeHtml(formatInr(p.rate15Day))}</strong>${
            p.rate15Day === lowest15 && active.length > 1 ? '<span class="best-price-tag">Best value</span>' : ''
          }`,
        (p) => p.rate15Day,
      ],
      ['Monthly (30d)', (p) => escapeHtml(formatInr(p.monthlyRate)), (p) => p.monthlyRate],
      ['Daily reference', (p) => `${escapeHtml(formatInr(p.dailyRate))} / day`, (p) => p.dailyRate],
      ['Security deposit', (p) => `${escapeHtml(formatInr(p.securityDeposit))} (refundable)`, (p) => p.securityDeposit],
      ['Buy price', (p) => escapeHtml(formatInr(p.buyPrice)), (p) => p.buyPrice],
      ['Condition', (p) => escapeHtml(p.condition), (p) => p.condition],
      ['Device age', (p) => `${escapeHtml(p.ageMonths)} months`, (p) => p.ageMonths],
      ...schemaFields.map(([key, label]) => [
        label,
        (p) => escapeHtml(p.specDetails?.[key] || '—'),
        (p) => p.specDetails?.[key] || '—',
      ]),
      ['Owner & rating', (p) => `${escapeHtml(p.owner)} · ${escapeHtml(p.rating)}`, (p) => p.owner],
      ['Location', (p) => escapeHtml(p.location), (p) => p.location],
    ];

    tbody.innerHTML = rows
      .map(([label, renderFn, rawFn]) => {
        const vals = active.map((p) => String(rawFn(p)));
        const hasDiff = active.length > 1 && new Set(vals).size > 1;
        return `
          <tr class="${hasDiff ? 'compare-row--diff' : ''}">
            <td>${escapeHtml(label)}</td>
            ${active.map((p) => `<td>${renderFn(p)}</td>`).join('')}
          </tr>
        `;
      })
      .join('');

    if (mobileWrap) {
      mobileWrap.innerHTML = active
        .map(
          (p) => `
          <article class="surface-card">
            <div class="compare-device-head__top">
              <span class="eyebrow">${escapeHtml(p.categoryLabel)}</span>
              <button type="button" class="btn-outline-sm" data-cmp-remove="${escapeHtml(p.id)}">Remove</button>
            </div>
            <a href="./device.html?id=${encodeURIComponent(p.id)}" class="compare-device-head__media">
              <img src="${escapeHtml(sanitizeUrl(p.image))}" alt="${escapeHtml(p.name)}" class="compare-device-head__img" />
            </a>
            <h3 class="card-heading" style="font-size:18px">${escapeHtml(p.name)}</h3>
            <div class="kv-list">
              ${rows.map(([label, renderFn]) => `<div class="kv-row"><span>${escapeHtml(label)}</span><span>${renderFn(p)}</span></div>`).join('')}
            </div>
            <button type="button" class="btn-neon-full" data-cmp-cart="${escapeHtml(p.id)}">+ Add to Cart (15d)</button>
          </article>
        `
        )
        .join('');
    }

    document.querySelectorAll('.compare-device-head__img').forEach((img) => attachImgFallback(img));
  }

  catSelect?.addEventListener('change', () => {
    activeCategory = normalizeCategory(catSelect.value);
    const sameCat = catalog.filter((p) => p.category === activeCategory);
    selectedIds = [sameCat[0]?.id || '', sameCat[1]?.id || '', ''];
    safeStorageSet(COMPARE_KEY, selectedIds.filter(Boolean));
    if (noticeEl) noticeEl.hidden = true;
    populateSelectors();
    renderComparison();
  });

  selectors.forEach((sel, idx) => {
    sel?.addEventListener('change', () => {
      selectedIds[idx] = sel.value;
      safeStorageSet(COMPARE_KEY, [...new Set(selectedIds.filter(Boolean))]);
      if (noticeEl) noticeEl.hidden = true;
      renderComparison();
    });
  });

  document.getElementById('compare-clear-btn')?.addEventListener('click', () => {
    selectedIds = ['', '', ''];
    safeStorageSet(COMPARE_KEY, []);
    if (noticeEl) noticeEl.hidden = true;
    populateSelectors();
    renderComparison();
  });

  const handleActionClick = (e) => {
    const rmBtn = e.target.closest('[data-cmp-remove]');
    if (rmBtn) {
      removeComparedId(rmBtn.dataset.cmpRemove);
      return;
    }
    const cartBtn = e.target.closest('[data-cmp-cart]');
    if (cartBtn) {
      const prod = catalog.find((p) => p.id === cartBtn.dataset.cmpCart);
      if (prod) {
        addToCart(prod.id, 'rent', DEFAULT_MIN_DAYS);
        showSiteToast(`Added "${prod.name}" (15d) to cart.`);
      }
    }
  };

  thead.addEventListener('click', handleActionClick);
  mobileWrap?.addEventListener('click', handleActionClick);

  populateSelectors();
  renderComparison();
  if (getApiBase()) {
    syncProductsFromBackend().then((fresh) => {
      catalog = fresh;
      populateSelectors();
      renderComparison();
    });
  }
}

// 8. Cart & Checkout Page (Delivery-driven start date + End-Date Calendar 15d–180d)
function initCartPage() {
  const listEl = document.getElementById('cart-items-list');
  if (!listEl) return;

  let catalog = getProducts(false);
  const emptyEl = document.getElementById('cart-empty');
  const clearBtn = document.getElementById('clear-cart-btn');
  const deliveryStartNote = document.getElementById('cart-delivery-start-note');
  const endDateWrap = document.getElementById('cart-end-date-wrap');
  const endDateInput = document.getElementById('cart-end-date');
  const returnNoteEl = document.getElementById('cart-return-note');
  const handoffSelect = document.getElementById('cart-handoff');
  const promoForm = document.getElementById('cart-promo-form');
  const promoInput = document.getElementById('cart-promo-input');
  const promoMsg = document.getElementById('cart-promo-msg');
  const checkoutBtn = document.getElementById('checkout-btn');
  const statusEl = document.getElementById('checkout-status');
  const errorEl = document.getElementById('checkout-error');

  const estDeliveryIso = getEstimatedDeliveryDateStr();
  if (deliveryStartNote) {
    deliveryStartNote.textContent = `Starts on confirmed delivery (est. ${estDeliveryIso})`;
  }
  if (endDateInput) {
    endDateInput.min = addDaysToIso(estDeliveryIso, DEFAULT_MIN_DAYS);
    endDateInput.max = addDaysToIso(estDeliveryIso, DEFAULT_MAX_DAYS);
    if (!endDateInput.value) endDateInput.value = endDateInput.min;
  }

  const PROMOS = Object.freeze({ RENT10: 0.1, WEEKEND15: 0.15 });
  let appliedPromo = '';

  function getActiveRentalDays() {
    if (!endDateInput?.value) return { valid: true, days: DEFAULT_MIN_DAYS, err: '' };
    const diff = diffDaysBetweenIso(estDeliveryIso, endDateInput.value);
    if (diff < DEFAULT_MIN_DAYS) {
      return {
        valid: false,
        days: DEFAULT_MIN_DAYS,
        err: `Expected return date must be at least 15 days after delivery (${endDateInput.min}).`,
      };
    }
    if (diff > DEFAULT_MAX_DAYS) {
      return {
        valid: false,
        days: DEFAULT_MAX_DAYS,
        err: `Expected return date cannot exceed 6 months (180 days) after delivery (${endDateInput.max}).`,
      };
    }
    return { valid: true, days: diff, err: '' };
  }

  function renderCart() {
    const rawCart = getCart();
    const items = rawCart
      .map((entry) => {
        const product = catalog.find((p) => p.id === entry.id);
        return product ? { entry, product } : null;
      })
      .filter(Boolean);

    if (items.length !== rawCart.length) saveCart(items.map((x) => x.entry));

    const dateCheck = getActiveRentalDays();
    const hasRentals = items.some(({ entry }) => entry.mode === 'rent');

    if (endDateWrap) endDateWrap.hidden = !hasRentals && items.length > 0;
    if (clearBtn) clearBtn.hidden = items.length === 0;
    if (emptyEl) emptyEl.hidden = items.length > 0;

    if (items.length === 0) {
      listEl.innerHTML = '';
    } else {
      listEl.innerHTML = items
        .map(({ entry, product }, idx) => {
          const quote = calculateRentalQuote(product, dateCheck.days, 'pickup');
          const linePrice = entry.mode === 'buy' ? product.buyPrice : quote.rentalCharge;
          return `
            <div class="cart-item">
              <div class="cart-item__left">
                <img src="${escapeHtml(sanitizeUrl(product.image))}" alt="${escapeHtml(product.name)}" class="cart-item__img" style="object-fit:contain" />
                <div>
                  <p class="eyebrow">${escapeHtml(product.categoryLabel)}</p>
                  <div class="account-item-row__title">${escapeHtml(product.name)}</div>
                  <div class="account-item-row__meta">
                    ${
                      entry.mode === 'buy'
                        ? `Direct buy: ${escapeHtml(formatInr(product.buyPrice))}`
                        : `${dateCheck.days}d rental · Refundable deposit ${escapeHtml(formatInr(quote.securityDeposit))}`
                    }
                  </div>
                </div>
              </div>
              <div class="cart-item__controls">
                <select class="cart-mini-input" data-cart-mode="${idx}" aria-label="Order type">
                  <option value="rent" ${entry.mode === 'rent' ? 'selected' : ''}>Rent</option>
                  <option value="buy" ${entry.mode === 'buy' ? 'selected' : ''}>Buy</option>
                </select>
                <strong>${escapeHtml(formatInr(linePrice))}</strong>
                <button type="button" class="btn-outline-sm" data-cart-remove="${idx}">Remove</button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    if (returnNoteEl) {
      if (!hasRentals) {
        returnNoteEl.textContent = '';
      } else if (!dateCheck.valid) {
        returnNoteEl.textContent = dateCheck.err;
        returnNoteEl.style.color = '#8f2323';
      } else {
        returnNoteEl.textContent = `Duration: ${dateCheck.days} days · Expected return: ${endDateInput?.value}`;
        returnNoteEl.style.color = '#475c50';
      }
    }

    let subtotal = 0;
    let deposit = 0;
    items.forEach(({ entry, product }) => {
      if (entry.mode === 'buy') {
        subtotal += product.buyPrice;
      } else {
        const q = calculateRentalQuote(product, dateCheck.days, 'pickup');
        subtotal += q.rentalCharge;
        deposit += q.securityDeposit;
      }
    });

    const deliveryFee = items.length > 0 && handoffSelect?.value === 'delivery' ? 150 : 0;
    const discountRate = PROMOS[appliedPromo] || 0;
    const discount = Math.round(subtotal * discountRate);
    const preWalletTotal = Math.max(0, subtotal + deliveryFee - discount + deposit);

    const session = getSession();
    const walletWrap = document.getElementById('cart-wallet-wrap');
    const walletCheckbox = document.getElementById('cart-use-wallet');
    const walletLabel = document.getElementById('cart-wallet-label');
    const walletRow = document.getElementById('cart-wallet-row');
    const localWallet = Number(safeJsonParse(safeStorageGet(WALLET_KEY), null)?.balance);
    const walletBalance = Number.isFinite(localWallet) && localWallet >= 0 ? localWallet : 0;

    if (walletWrap && walletLabel) {
      walletWrap.hidden = !session || items.length === 0 || walletBalance <= 0;
      walletLabel.textContent = `Apply RentIT Wallet credits (${formatInr(walletBalance)} available)`;
    }

    const walletApplied =
      session && walletCheckbox?.checked && preWalletTotal > 0 ? Math.min(walletBalance, preWalletTotal) : 0;
    if (walletRow) walletRow.hidden = walletApplied === 0;
    const walletDiscountEl = document.getElementById('cart-wallet-discount');
    if (walletDiscountEl) walletDiscountEl.textContent = `-${formatInr(walletApplied)}`;

    const total = Math.max(0, preWalletTotal - walletApplied);
    document.getElementById('cart-subtotal').textContent = formatInr(subtotal);
    document.getElementById('cart-delivery').textContent = formatInr(deliveryFee);
    document.getElementById('cart-discount').textContent = `-${formatInr(discount)}`;
    document.getElementById('cart-deposit').textContent = formatInr(deposit);
    document.getElementById('cart-total').textContent = formatInr(total);
    if (checkoutBtn) checkoutBtn.disabled = items.length === 0 || (hasRentals && !dateCheck.valid);

    return { walletApplied, walletBalance, dateCheck };
  }

  listEl.addEventListener('change', (e) => {
    const modeSel = e.target.closest('[data-cart-mode]');
    if (!modeSel) return;
    const idx = Number(modeSel.dataset.cartMode);
    const cart = getCart();
    if (cart[idx]) {
      cart[idx].mode = modeSel.value === 'buy' ? 'buy' : 'rent';
      saveCart(cart);
      renderCart();
    }
  });

  listEl.addEventListener('click', (e) => {
    const rmBtn = e.target.closest('[data-cart-remove]');
    if (!rmBtn) return;
    const cart = getCart();
    cart.splice(Number(rmBtn.dataset.cartRemove), 1);
    saveCart(cart);
    renderCart();
  });

  clearBtn?.addEventListener('click', () => {
    appliedPromo = '';
    if (promoInput) promoInput.value = '';
    if (promoMsg) promoMsg.hidden = true;
    const cb = document.getElementById('cart-use-wallet');
    if (cb) cb.checked = false;
    saveCart([]);
    renderCart();
  });

  endDateInput?.addEventListener('change', renderCart);
  handoffSelect?.addEventListener('change', renderCart);
  document.getElementById('cart-use-wallet')?.addEventListener('change', renderCart);

  promoForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = (promoInput?.value || '').trim().toUpperCase();
    if (!code) {
      appliedPromo = '';
      if (promoMsg) promoMsg.hidden = true;
    } else if (PROMOS[code]) {
      appliedPromo = code;
      if (promoMsg) {
        promoMsg.textContent = `Applied ${code} (${Math.round(PROMOS[code] * 100)}% off rental subtotal).`;
        promoMsg.hidden = false;
      }
    } else if (promoMsg) {
      appliedPromo = '';
      promoMsg.textContent = 'Invalid promo code. Try RENT10 or WEEKEND15.';
      promoMsg.hidden = false;
    }
    renderCart();
  });

  const chkModal = document.getElementById('checkout-payment-modal');
  const chkRef = document.getElementById('chk-modal-ref');
  const chkSummary = document.getElementById('chk-modal-summary');
  const chkMethodSection = document.getElementById('chk-method-section');
  const chkMethodBtns = document.querySelectorAll('[data-chk-method]');
  const chkPanelUpi = document.getElementById('chk-panel-upi');
  const chkPanelBank = document.getElementById('chk-panel-netbanking');
  const chkPanelCard = document.getElementById('chk-panel-card');
  const chkErr = document.getElementById('chk-modal-error');
  const chkConfirmBtn = document.getElementById('chk-pay-confirm-btn');
  const chkFailBtn = document.getElementById('chk-pay-fail-btn');
  const chkCancelBtn = document.getElementById('chk-pay-cancel-btn');
  const receiptEl = document.getElementById('checkout-receipt');

  let activeCheckoutGatewayOrderId = null;
  let activeCheckoutMethod = 'UPI';
  let activeCheckoutPayable = 0;

  function setCheckoutMethod(method) {
    activeCheckoutMethod = method;
    chkMethodBtns.forEach((b) => b.classList.toggle('account-tab-btn--active', b.dataset.chkMethod === method));
    if (chkPanelUpi) chkPanelUpi.hidden = method !== 'UPI';
    if (chkPanelBank) chkPanelBank.hidden = method !== 'NETBANKING';
    if (chkPanelCard) chkPanelCard.hidden = method !== 'CARD_TOKENIZED';
  }

  chkMethodBtns.forEach((b) => b.addEventListener('click', () => setCheckoutMethod(b.dataset.chkMethod || 'UPI')));

  function buildCheckoutPaymentLabel() {
    if (activeCheckoutPayable <= 0) return 'RentIT Wallet Credits';
    if (activeCheckoutMethod === 'UPI') {
      const vpa = document.getElementById('chk-upi-id')?.value.trim() || '';
      if (!/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(vpa)) {
        throw new Error('Enter a valid UPI ID (e.g. name@okaxis).');
      }
      return `UPI (${vpa})`;
    }
    if (activeCheckoutMethod === 'NETBANKING') {
      const bank = document.getElementById('chk-bank-select')?.value || 'HDFC Bank';
      return `NetBanking (${bank})`;
    }
    const holder = document.getElementById('chk-card-holder')?.value.trim() || '';
    const last4 = document.getElementById('chk-card-last4')?.value.trim() || '';
    if (!holder || !/^\d{4}$/.test(last4)) {
      throw new Error('Enter cardholder name and 4-digit card mask.');
    }
    return `Tokenized Card (${holder} · •••• ${last4})`;
  }

  function renderReceipt(res) {
    if (!receiptEl) return;
    receiptEl.innerHTML = `
      <p class="eyebrow">Verified Payment Receipt</p>
      <div class="kv-row"><span>Order IDs</span><strong>#${(res.order_ids || []).join(', #')}</strong></div>
      ${res.gateway_payment_id ? `<div class="kv-row"><span>Transaction ID</span><strong>${escapeHtml(res.gateway_payment_id)}</strong></div>` : ''}
      <div class="kv-row"><span>Method</span><strong>${escapeHtml(res.payment_label || res.payment_method || 'Verified')}</strong></div>
      <div class="kv-row"><span>Paid via gateway</span><strong>${escapeHtml(formatInr(res.total_paid ?? 0))}</strong></div>
      ${res.wallet_used > 0 ? `<div class="kv-row"><span>Wallet credits used</span><strong>${escapeHtml(formatInr(res.wallet_used))}</strong></div>` : ''}
      <div class="kv-row"><span>Refundable deposit held</span><strong>${escapeHtml(formatInr(res.deposit ?? 0))}</strong></div>
      <div class="kv-row"><span>Est. delivery (rental start)</span><strong>${escapeHtml(res.estimated_delivery_date || '')}</strong></div>
    `;
    receiptEl.hidden = false;
  }

  checkoutBtn?.addEventListener('click', async () => {
    if (statusEl) statusEl.hidden = true;
    if (errorEl) errorEl.hidden = true;
    if (receiptEl) receiptEl.hidden = true;
    const items = getCart();
    if (items.length === 0) return;

    const session = getSession();
    if (!session) {
      if (errorEl) {
        errorEl.innerHTML = 'Please <a href="./login.html?next=cart" style="text-decoration:underline">sign in</a> to proceed to payment.';
        errorEl.hidden = false;
      }
      return;
    }

    const summary = renderCart();
    if (!summary.dateCheck.valid) {
      if (errorEl) {
        errorEl.textContent = summary.dateCheck.err;
        errorEl.hidden = false;
      }
      return;
    }

    checkoutBtn.disabled = true;
    try {
      if (getApiBase()) {
        const initRes = await apiRequest('/api/checkout/initiate', {
          method: 'POST',
          body: JSON.stringify({
            items: items.map((i) => ({ id: i.id, mode: i.mode, days: summary.dateCheck.days, endDate: endDateInput?.value })),
            endDate: endDateInput?.value || '',
            handoff: handoffSelect?.value || 'delivery',
            promoCode: appliedPromo,
            useWallet: Boolean(document.getElementById('cart-use-wallet')?.checked),
            payment_method: activeCheckoutMethod,
          }),
        });

        activeCheckoutGatewayOrderId = initRes.gateway_order_id;
        const b = initRes.breakdown || {};
        activeCheckoutPayable = Number(b.payable_amount || 0);

        if (chkRef) chkRef.textContent = `Order Ref: ${activeCheckoutGatewayOrderId}`;
        if (chkSummary) {
          chkSummary.innerHTML = `
            <div class="kv-row"><span>Rental / purchase subtotal</span><strong>${escapeHtml(formatInr(b.subtotal))}</strong></div>
            <div class="kv-row"><span>Delivery fee</span><strong>${escapeHtml(formatInr(b.delivery_fee))}</strong></div>
            <div class="kv-row"><span>Promo discount</span><strong>-${escapeHtml(formatInr(b.promo_discount))}</strong></div>
            <div class="kv-row"><span>Refundable security deposit</span><strong>${escapeHtml(formatInr(b.deposit))}</strong></div>
            ${b.wallet_used > 0 ? `<div class="kv-row"><span>Wallet credits applied</span><strong>-${escapeHtml(formatInr(b.wallet_used))}</strong></div>` : ''}
            <div class="section-divider"></div>
            <div class="kv-row"><strong>Payable now</strong><strong>${escapeHtml(formatInr(activeCheckoutPayable))}</strong></div>
          `;
        }
        if (chkMethodSection) chkMethodSection.hidden = activeCheckoutPayable <= 0;
        if (chkConfirmBtn) {
          chkConfirmBtn.textContent =
            activeCheckoutPayable <= 0 ? 'Confirm using Wallet Credits' : `Pay ${formatInr(activeCheckoutPayable)} securely`;
        }
        if (chkErr) chkErr.hidden = true;
        if (chkModal) chkModal.hidden = false;
        return;
      }

      // Local static fallback
      items.forEach((entry) => {
        const prod = catalog.find((p) => p.id === entry.id);
        if (!prod) return;
        if (entry.mode === 'buy') {
          recordAccountActivity('orders', { id: prod.id, name: prod.name, price: formatInr(prod.buyPrice), status: 'Confirmed', status_code: 'CONFIRMED' });
        } else {
          const q = calculateRentalQuote(prod, summary.dateCheck.days, 'pickup');
          recordAccountActivity('rentals', {
            id: prod.id,
            name: `${prod.name} (${summary.dateCheck.days}d)`,
            price: formatInr(q.rentalCharge),
            status: 'Pending Approval',
            status_code: 'PENDING',
            date: `Ends ${endDateInput?.value} (starts on delivery)`,
          });
        }
      });
      if (summary.walletApplied > 0) {
        safeStorageSet(WALLET_KEY, { balance: Math.max(0, summary.walletBalance - summary.walletApplied) });
      }
      saveCart([]);
      appliedPromo = '';
      renderCart();
      if (statusEl) {
        statusEl.innerHTML = 'Booking request submitted! <a href="./account.html?tab=rentals" style="text-decoration:underline">View in My rentals</a>.';
        statusEl.hidden = false;
      }
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = err.message || 'Could not start payment checkout.';
        errorEl.hidden = false;
      }
    } finally {
      checkoutBtn.disabled = getCart().length === 0;
    }
  });

  async function submitCheckoutGateway(outcome) {
    if (!activeCheckoutGatewayOrderId || !getApiBase()) return;
    if (chkErr) chkErr.hidden = true;
    let label = '';
    if (outcome === 'SUCCESS') {
      try {
        label = buildCheckoutPaymentLabel();
      } catch (valErr) {
        if (chkErr) {
          chkErr.textContent = valErr.message;
          chkErr.hidden = false;
        }
        return;
      }
    }
    chkConfirmBtn.disabled = true;
    chkFailBtn.disabled = true;
    try {
      const res = await apiRequest('/api/checkout/confirm', {
        method: 'POST',
        body: JSON.stringify({
          gateway_order_id: activeCheckoutGatewayOrderId,
          payment_method: activeCheckoutPayable <= 0 ? 'WALLET' : activeCheckoutMethod,
          payment_label: label,
          outcome,
        }),
      });
      const session = getSession();
      if (session && typeof res.wallet_balance === 'number') {
        saveSession(session.name, session.email, session.role, res.wallet_balance);
      }
      await syncProductsFromBackend();
      if (chkModal) chkModal.hidden = true;
      saveCart([]);
      appliedPromo = '';
      renderCart();
      if (statusEl) {
        statusEl.innerHTML = `${escapeHtml(res.message)} <a href="./account.html?tab=rentals" style="text-decoration:underline">Track in My rentals</a>.`;
        statusEl.hidden = false;
      }
      renderReceipt(res);
    } catch (err) {
      if (chkErr) {
        chkErr.textContent = err.message || 'Payment verification failed.';
        chkErr.hidden = false;
      }
    } finally {
      chkConfirmBtn.disabled = false;
      chkFailBtn.disabled = false;
    }
  }

  chkConfirmBtn?.addEventListener('click', () => submitCheckoutGateway('SUCCESS'));
  chkFailBtn?.addEventListener('click', () => submitCheckoutGateway('FAILED'));
  chkCancelBtn?.addEventListener('click', () => {
    if (chkModal) chkModal.hidden = true;
  });

  renderCart();
  if (getApiBase()) {
    syncProductsFromBackend().then((fresh) => {
      catalog = fresh;
      renderCart();
    });
    if (getSession()) {
      apiRequest('/api/wallet', { method: 'GET' })
        .then((res) => {
          if (res && typeof res.wallet_balance === 'number') {
            safeStorageSet(WALLET_KEY, { balance: res.wallet_balance });
            renderCart();
          }
        })
        .catch(() => null);
    }
  }
}

// 9. Relevant Bundles & Deals Page
function initOffersPage() {
  const grid = document.getElementById('bundles-grid');
  if (!grid) return;

  let catalog = getProducts(false);
  let activeBundles = [];
  const slider = document.getElementById('bundle-days-slider');
  const daysLabel = document.getElementById('bundle-days-label');
  const modal = document.getElementById('bundle-detail-modal');
  const modalUse = document.getElementById('bundle-modal-use');
  const modalTitle = document.getElementById('bundle-modal-title');
  const modalBody = document.getElementById('bundle-modal-body');
  const modalAdd = document.getElementById('bundle-modal-add');
  const modalClose = document.getElementById('bundle-modal-close');
  let modalBundleRef = null;

  function computeLocalBundles(days) {
    return DEFAULT_BUNDLES.map((b) => {
      const devices = b.deviceIds.map((id) => catalog.find((p) => p.id === id)).filter(Boolean);
      const individualDevices = devices.reduce((sum, d) => sum + calculateRentalQuote(d, days).rentalCharge, 0);
      const accessoriesTotal = b.accessories.reduce((sum, a) => sum + Math.round(a.dailyRate * days * 0.75), 0);
      const individualTotal = individualDevices + accessoriesTotal;
      const discountAmount = Math.round(individualTotal * (b.discountPercent / 100));
      return {
        ...b,
        days,
        devices,
        individualTotal,
        discountAmount,
        bundleTotal: Math.max(0, individualTotal - discountAmount),
        securityDeposit: devices.reduce((sum, d) => sum + d.securityDeposit, 0),
      };
    });
  }

  async function loadAndRenderBundles() {
    const days = Math.max(DEFAULT_MIN_DAYS, Math.min(DEFAULT_MAX_DAYS, Number(slider?.value) || DEFAULT_MIN_DAYS));
    if (daysLabel) daysLabel.textContent = `${days} days`;

    if (getApiBase()) {
      try {
        const res = await apiRequest(`/api/bundles?days=${days}`, { method: 'GET' });
        if (Array.isArray(res) && res.length > 0) {
          activeBundles = res;
        } else {
          activeBundles = computeLocalBundles(days);
        }
      } catch {
        activeBundles = computeLocalBundles(days);
      }
    } else {
      activeBundles = computeLocalBundles(days);
    }

    grid.innerHTML = activeBundles
      .map((bundle) => {
        const primary = bundle.devices[0];
        return `
          <article class="bundle-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span class="pill-badge">${escapeHtml(bundle.intendedUse)} · Save ${escapeHtml(bundle.discountPercent)}%</span>
              <span class="body-muted-sm">Save ${escapeHtml(formatInr(bundle.discountAmount))}</span>
            </div>
            <h3 class="product-card__title">${escapeHtml(bundle.title)}</h3>
            <p class="body-muted-sm">${escapeHtml(bundle.description)}</p>
            <div class="bundle-items-list">
              ${bundle.devices
                .map(
                  (d) => `<div class="kv-row"><span><strong>${escapeHtml(d.name)}</strong></span><span>${escapeHtml(formatInr(calculateRentalQuote(d, days).rentalCharge))}</span></div>`
                )
                .join('')}
              ${(bundle.accessories || [])
                .map(
                  (a) => `<div class="kv-row"><span>+ ${escapeHtml(a.name)}</span><span>${escapeHtml(formatInr(Math.round(a.dailyRate * days * 0.75)))}</span></div>`
                )
                .join('')}
            </div>
            <div class="kv-row">
              <span>${days}-day bundle rate</span>
              <span><s style="color:#657b6f;margin-right:6px">${escapeHtml(formatInr(bundle.individualTotal))}</s><strong>${escapeHtml(formatInr(bundle.bundleTotal))}</strong></span>
            </div>
            <div class="btn-row-equal">
              <button type="button" class="btn-outline-sm btn-outline-sm--full" data-bundle-view="${escapeHtml(bundle.id)}">
                View contents
              </button>
              ${
                primary
                  ? `<a href="./device.html?id=${encodeURIComponent(primary.id)}" class="btn-outline-sm btn-outline-sm--full">Device only</a>`
                  : ''
              }
            </div>
            <button type="button" class="btn-neon-full" data-bundle-id="${escapeHtml(bundle.id)}">
              Add bundle (${days} days) to cart
            </button>
          </article>
        `;
      })
      .join('');
  }

  function addBundleToCart(bundle) {
    if (!bundle) return;
    const days = Math.max(DEFAULT_MIN_DAYS, Math.min(DEFAULT_MAX_DAYS, Number(slider?.value) || DEFAULT_MIN_DAYS));
    (bundle.devices || []).forEach((d) => addToCart(d.id, 'rent', days, { bundleTitle: bundle.title }));
    showSiteToast(`Added "${bundle.title}" (${days}d) to cart.`);
  }

  slider?.addEventListener('change', loadAndRenderBundles);
  slider?.addEventListener('input', () => {
    if (daysLabel) daysLabel.textContent = `${slider.value} days`;
  });

  grid.addEventListener('click', (e) => {
    const viewBtn = e.target.closest('[data-bundle-view]');
    if (viewBtn) {
      const b = activeBundles.find((x) => x.id === viewBtn.dataset.bundleView);
      if (!b || !modal) return;
      modalBundleRef = b;
      if (modalUse) modalUse.textContent = `${b.intendedUse} · ${b.categoryLabel}`;
      if (modalTitle) modalTitle.textContent = b.title;
      if (modalBody) {
        modalBody.innerHTML =
          `<p class="body-muted-sm">${escapeHtml(b.description)}</p>` +
          b.devices.map((d) => `<div class="kv-row"><strong>${escapeHtml(d.name)}</strong><span>Deposit ${escapeHtml(formatInr(d.securityDeposit))}</span></div>`).join('') +
          (b.accessories || []).map((a) => `<div class="kv-row"><span>${escapeHtml(a.name)}</span><span>Compatible accessory</span></div>`).join('') +
          `<div class="section-divider"></div><div class="kv-row"><strong>Bundle total (${b.days}d)</strong><strong>${escapeHtml(formatInr(b.bundleTotal))}</strong></div>`;
      }
      modal.hidden = false;
      return;
    }

    const addBtn = e.target.closest('[data-bundle-id]');
    if (addBtn) {
      const b = activeBundles.find((x) => x.id === addBtn.dataset.bundleId);
      addBundleToCart(b);
    }
  });

  modalClose?.addEventListener('click', () => {
    if (modal) modal.hidden = true;
  });
  modalAdd?.addEventListener('click', () => {
    addBundleToCart(modalBundleRef);
    if (modal) modal.hidden = true;
  });
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.hidden = true;
  });

  document.querySelectorAll('[data-copy-code]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const code = btn.dataset.copyCode || '';
      try {
        await navigator.clipboard?.writeText(code);
      } catch {
        // Fallback toast
      }
      showSiteToast(`Promo code ${code} copied`);
    });
  });

  loadAndRenderBundles();
}

// 10. Account Workspace (Dashboard, Rentals Lifecycle, Listings Delete/Requests, Wishlist, Verified Wallet, Profile)
function initAccountPage() {
  const signedInWrap = document.getElementById('account-signed-in');
  const guestCard = document.getElementById('account-guest-card');
  if (!signedInWrap || !guestCard) return;

  const session = getSession();
  if (!session) {
    guestCard.hidden = false;
    return;
  }

  signedInWrap.hidden = false;
  const params = new URLSearchParams(window.location.search);
  const validTabs = new Set(['dashboard', 'rentals', 'orders', 'listings', 'wishlist', 'wallet', 'messages', 'notifications', 'profile']);
  let activeTab = validTabs.has(params.get('tab')) ? params.get('tab') : 'dashboard';

  const TAB_TITLES = {
    dashboard: 'Account dashboard',
    rentals: 'My rentals',
    orders: 'My purchase orders',
    listings: 'My listings & incoming requests',
    wishlist: 'Saved wishlist',
    wallet: 'RentIT Wallet & payment history',
    messages: 'Messages & Chat',
    notifications: 'Notifications',
    profile: 'Profile settings',
  };

  const tabBtns = document.querySelectorAll('[data-account-tab]');
  const panelTitle = document.getElementById('account-panel-title');
  const panelBody = document.getElementById('account-panel-body');

  // Wallet Checkout Modal Elements
  const walletModal = document.getElementById('wallet-checkout-modal');
  const walletSummary = document.getElementById('wallet-checkout-summary');
  const walletMethodSel = document.getElementById('wallet-method-select');
  const walletErr = document.getElementById('wallet-checkout-error');
  const walletConfirmBtn = document.getElementById('wallet-pay-confirm-btn');
  const walletFailBtn = document.getElementById('wallet-pay-fail-btn');
  const walletCancelBtn = document.getElementById('wallet-pay-cancel-btn');

  // Confirmation Modal Elements
  const confirmModal = document.getElementById('account-confirm-modal');
  const confirmTitle = document.getElementById('acc-confirm-title');
  const confirmDesc = document.getElementById('acc-confirm-desc');
  const confirmOk = document.getElementById('acc-confirm-ok');
  const confirmCancel = document.getElementById('acc-confirm-cancel');
  let pendingConfirmFn = null;

  let activityState = getAccountActivity();
  let walletData = {
    wallet_balance: Number(safeJsonParse(safeStorageGet(WALLET_KEY), null)?.balance || 0),
    policy_note: 'Wallet balance can be used for rentals and security deposits. Non-withdrawable.',
    transactions: [],
  };
  let profileData = { ...session, phone: '', address: '' };
  let activeGatewayOrderId = null;

  function openConfirmModal(title, desc, fn) {
    pendingConfirmFn = fn;
    if (confirmTitle) confirmTitle.textContent = title;
    if (confirmDesc) confirmDesc.textContent = desc;
    if (confirmModal) confirmModal.hidden = false;
  }

  confirmCancel?.addEventListener('click', () => {
    if (confirmModal) confirmModal.hidden = true;
    pendingConfirmFn = null;
  });
  confirmOk?.addEventListener('click', async () => {
    if (typeof pendingConfirmFn === 'function') {
      confirmOk.disabled = true;
      try {
        await pendingConfirmFn();
      } finally {
        confirmOk.disabled = false;
      }
    }
    if (confirmModal) confirmModal.hidden = true;
    pendingConfirmFn = null;
  });

  let chatThreads = [];
  let activeThreadId = params.get('conv') ? `conv-${params.get('conv')}` : null;
  let highlightMsgId = params.get('msg') ? Number(params.get('msg')) : null;
  let showOfferComposer = params.get('negotiate') === '1';
  let activeChatFilter = 'all';
  let chatLoadError = '';
  let chatSendState = '';

  function formatMsgTimestamp(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function renderTimelineMessageHtml(m, thread) {
    const ts = formatMsgTimestamp(m.created_at);
    const hlClass = highlightMsgId && Number(highlightMsgId) === Number(m.message_id) ? ' chat-msg--highlight' : '';

    if (m.message_type === 'OFFER_ACCEPTED' || m.message_type === 'OFFER_REJECTED' || m.message_type === 'RENTAL_EVENT') {
      return `<div class="chat-event-pill${hlClass}" data-msg-id="${m.message_id}">${escapeHtml(m.body)} <span style="opacity:0.75">· ${escapeHtml(ts)}</span></div>`;
    }

    if (m.proposed_daily_rate !== null && m.proposed_daily_rate !== undefined) {
      const statusLower = String(m.offer_status || 'PENDING').toLowerCase();
      const origRate = m.original_daily_rate || thread.device_daily_rate;
      const isCounter = m.message_type === 'COUNTEROFFER';
      const canRespond = m.offer_status === 'PENDING' && !m.is_mine;
      const canPlaceOrder = m.offer_status === 'ACCEPTED' && thread.perspective !== 'owner';
      const suggestedCounter = Math.max(25, Math.round((Number(m.proposed_daily_rate) + Number(origRate || m.proposed_daily_rate)) / 2));

      return `
        <div class="negotiation-card${m.is_mine ? ' negotiation-card--mine' : ''}${hlClass}" data-msg-id="${m.message_id}">
          <div class="negotiation-card__head">
            <span class="negotiation-card__eyebrow">${isCounter ? 'Counteroffer' : 'Negotiation Request'}</span>
            <span class="offer-status-pill offer-status-pill--${escapeHtml(statusLower)}">${escapeHtml(m.offer_status || 'PENDING')}</span>
          </div>
          <div class="negotiation-card__price-row">
            <span class="negotiation-card__price">${escapeHtml(formatInr(m.proposed_daily_rate))} / day</span>
            ${origRate ? `<span class="negotiation-card__orig">Listed: ${escapeHtml(formatInr(origRate))}/d</span>` : ''}
            ${m.rental_days ? `<span class="pill-badge">${m.rental_days} days</span>` : ''}
          </div>
          <div style="font-size:13px">${escapeHtml(m.body)}</div>
          <div class="body-muted-sm">From ${escapeHtml(m.sender_name)} · ${escapeHtml(ts)}</div>
          ${
            canRespond
              ? `
            <div class="negotiation-card__actions">
              <button type="button" class="btn-neon-sm" data-offer-action="accept" data-msg-id="${m.message_id}">Accept</button>
              <button type="button" class="btn-outline-sm" data-toggle-counter="${m.message_id}">Counteroffer</button>
              <button type="button" class="btn-outline-sm" style="color:#b42318;border-color:#f0b4b4" data-offer-action="reject" data-msg-id="${m.message_id}">Reject</button>
            </div>
            <div id="counter-form-${m.message_id}" class="negotiation-card__counter-form" hidden>
              <input id="counter-price-${m.message_id}" type="number" min="1" step="1" class="form-input" style="width:130px" value="${suggestedCounter}" placeholder="₹ / day" />
              <button type="button" class="btn-neon-sm" data-counter-submit="${m.message_id}">Send counteroffer</button>
            </div>
          `
              : ''
          }
          ${
            canPlaceOrder
              ? `<div class="negotiation-card__actions"><button type="button" class="btn-neon-sm" data-place-offer-order="${m.message_id}">Rent / Place order at ${escapeHtml(formatInr(m.proposed_daily_rate))}/d</button></div>`
              : ''
          }
          ${
            m.offer_status === 'CONVERTED' && m.accepted_order_id
              ? `<div class="best-price-tag">Order #${escapeHtml(String(m.accepted_order_id))} created ✓</div>`
              : ''
          }
          ${
            m.offer_status !== 'PENDING' && m.responded_by_name
              ? `<div class="body-muted-sm">${escapeHtml(m.offer_status)} by ${escapeHtml(m.responded_by_name)}</div>`
              : ''
          }
        </div>
      `;
    }

    return `
      <div class="chat-bubble${m.is_mine ? ' chat-bubble--mine' : ''}${hlClass}" data-msg-id="${m.message_id}">
        <div class="chat-bubble__meta">
          <strong>${escapeHtml(m.sender_name)}</strong>
          <span>${escapeHtml(ts)}</span>
        </div>
        <div class="chat-bubble__text">${escapeHtml(m.body)}</div>
      </div>
    `;
  }

  async function refreshAccountData() {
    if (!getApiBase()) return;
    chatLoadError = '';
    try {
      const [meRes, actRes, walRes, chatRes] = await Promise.all([
        apiRequest('/api/auth/me', { method: 'GET' }),
        apiRequest('/api/account/activity', { method: 'GET' }),
        apiRequest('/api/wallet', { method: 'GET' }).catch(() => null),
        apiRequest('/api/chat/threads', { method: 'GET' }).catch((err) => {
          chatLoadError = err?.message || 'Unable to load chats.';
          return null;
        }),
      ]);
      if (meRes) {
        const u = meRes.user || meRes;
        profileData = { ...profileData, ...u };
        saveSession(u.name, u.email, u.role, u.wallet_balance);
      }
      if (actRes) activityState = actRes;
      if (walRes) walletData = walRes;
      if (chatRes && Array.isArray(chatRes.threads)) {
        chatThreads = chatRes.threads;
        if ((!activeThreadId || !chatThreads.some((t) => t.thread_id === activeThreadId)) && chatThreads.length > 0) {
          activeThreadId = chatThreads[0].thread_id;
        }
        const curTh = chatThreads.find((t) => t.thread_id === activeThreadId);
        if (activeTab === 'messages' && curTh && curTh.unread_count > 0) {
          curTh.unread_count = 0;
          apiRequest('/api/chat/read', {
            method: 'POST',
            body: JSON.stringify({ conversation_id: curTh.conversation_id }),
          }).catch(() => null);
        }
      }
    } catch (err) {
      if (err && err.status === 401) {
        clearSession();
        updateAuthNavigation();
        signedInWrap.hidden = true;
        guestCard.hidden = false;
      }
    }
  }

  function renderTab() {
    tabBtns.forEach((b) => b.classList.toggle('account-tab-btn--active', b.dataset.accountTab === activeTab));
    if (panelTitle) panelTitle.textContent = TAB_TITLES[activeTab] || 'My account';
    if (!panelBody) return;

    const currentBalance = getApiBase()
      ? Number(walletData.wallet_balance || 0)
      : Number(safeJsonParse(safeStorageGet(WALLET_KEY), null)?.balance || 0);

    if (activeTab === 'dashboard') {
      panelBody.innerHTML = `
        <div class="form-grid-2">
          <div class="pricing-highlight-box">
            <span class="eyebrow">Active &amp; requested rentals</span>
            <strong style="font-size:26px">${activityState.rentals.length}</strong>
            <button type="button" class="btn-outline-sm" data-jump-tab="rentals">View rentals</button>
          </div>
          <div class="pricing-highlight-box">
            <span class="eyebrow">My device listings</span>
            <strong style="font-size:26px">${activityState.listings.length}</strong>
            <button type="button" class="btn-outline-sm" data-jump-tab="listings">Manage listings</button>
          </div>
          <div class="pricing-highlight-box">
            <span class="eyebrow">Wallet balance (non-withdrawable)</span>
            <strong style="font-size:26px">${escapeHtml(formatInr(currentBalance))}</strong>
            <button type="button" class="btn-neon-sm" data-jump-tab="wallet">Open wallet &amp; add money</button>
          </div>
          <div class="pricing-highlight-box">
            <span class="eyebrow">Saved wishlist items</span>
            <strong style="font-size:26px">${activityState.wishlist.length}</strong>
            <button type="button" class="btn-outline-sm" data-jump-tab="wishlist">Open wishlist</button>
          </div>
        </div>
      `;
      return;
    }

    if (activeTab === 'wallet') {
      const txs = Array.isArray(walletData.transactions) ? walletData.transactions : [];
      panelBody.innerHTML = `
        <div class="pricing-highlight-box">
          <div class="kv-row">
            <div>
              <div class="account-item-row__title">Available RentIT Wallet Balance</div>
              <div class="account-item-row__meta">${escapeHtml(walletData.policy_note || 'Usable for rentals and deposits; non-withdrawable.')}</div>
            </div>
            <strong style="font-size:24px">${escapeHtml(formatInr(currentBalance))}</strong>
          </div>
          <form id="wallet-add-form" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px" novalidate>
            <input id="wallet-topup-amount" type="number" min="100" max="100000" step="50" value="1000" class="form-input" style="max-width:200px" aria-label="Amount to add" />
            <button type="submit" class="btn-neon-sm">Add money via checkout</button>
          </form>
          <div id="wallet-add-err" class="status-banner status-banner--error" hidden></div>
        </div>

        <h3 class="card-heading" style="font-size:18px;margin-top:8px">Transaction history</h3>
        ${
          txs.length === 0
            ? '<p class="body-muted">No wallet transactions recorded yet.</p>'
            : txs
                .map((tx) => {
                  const pillCls =
                    tx.status === 'SUCCESS'
                      ? 'tx-status-pill--success'
                      : tx.status === 'FAILED'
                        ? 'tx-status-pill--failed'
                        : 'tx-status-pill--pending';
                  return `
                    <div class="account-item-row">
                      <div>
                        <div class="account-item-row__title">${escapeHtml(tx.tx_type_label || tx.tx_type)}</div>
                        <div class="account-item-row__meta">
                          ${escapeHtml(tx.description || '')} · ${escapeHtml(tx.payment_method || '')} · ${escapeHtml(String(tx.created_at || '').slice(0, 10))}
                        </div>
                      </div>
                      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                        <strong>${escapeHtml(formatInr(tx.amount))}</strong>
                        <span class="tx-status-pill ${pillCls}">${escapeHtml(tx.status)}</span>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      `;
      return;
    }

    if (activeTab === 'profile') {
      panelBody.innerHTML = `
        <form id="profile-settings-form" class="auth-form" novalidate>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label" for="prof-name">Full name</label>
              <input id="prof-name" type="text" class="form-input" value="${escapeHtml(profileData.name || session.name)}" required />
            </div>
            <div class="form-field">
              <label class="form-label" for="prof-email">Email</label>
              <input id="prof-email" type="email" class="form-input" value="${escapeHtml(profileData.email || session.email)}" disabled />
            </div>
            <div class="form-field">
              <label class="form-label" for="prof-phone">Phone number</label>
              <input id="prof-phone" type="tel" class="form-input" value="${escapeHtml(profileData.phone || '')}" placeholder="9876543210" />
            </div>
            <div class="form-field">
              <label class="form-label" for="prof-address">City / delivery address</label>
              <input id="prof-address" type="text" class="form-input" value="${escapeHtml(profileData.address || '')}" placeholder="Bengaluru, IN" />
            </div>
          </div>
          <div id="prof-status" class="status-banner status-banner--success" hidden></div>
          <div id="prof-error" class="status-banner status-banner--error" hidden></div>
          <button type="submit" class="btn-neon-sm">Save profile changes</button>
        </form>
      `;
      return;
    }

    if (activeTab === 'listings') {
      const listings = activityState.listings || [];
      const incoming = activityState.owner_orders || [];
      panelBody.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <h3 class="card-heading" style="font-size:18px">Published listings</h3>
          <a href="./list-device.html" class="btn-neon-sm">+ List a new device</a>
        </div>
        ${
          listings.length === 0
            ? '<p class="body-muted">You have not listed any devices yet.</p>'
            : listings
                .map(
                  (item) => `
                  <div class="account-item-row">
                    <div>
                      <div class="account-item-row__title">${escapeHtml(item.name)}</div>
                      <div class="account-item-row__meta">${escapeHtml(item.category || '')} · ${escapeHtml(item.status)} · ${escapeHtml(item.date)}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <strong>${escapeHtml(item.price)}</strong>
                      <a href="./device.html?id=${encodeURIComponent(item.id)}" class="btn-outline-sm">View</a>
                      <button type="button" class="btn-outline-sm" data-delete-listing="${escapeHtml(item.id)}" data-listing-name="${escapeHtml(item.name)}">Delete listing</button>
                    </div>
                  </div>
                `
                )
                .join('')
        }
        <div class="section-divider" style="margin:8px 0"></div>
        <h3 class="card-heading" style="font-size:18px">Incoming booking requests (Owner actions)</h3>
        ${
          incoming.length === 0
            ? '<p class="body-muted">No incoming rental or purchase requests for your listings yet.</p>'
            : incoming
                .map((o) => `
                  <div class="account-item-row">
                    <div>
                      <div class="account-item-row__title">#${o.order_id} · ${escapeHtml(o.name)} (${escapeHtml(o.order_type)})</div>
                      <div class="account-item-row__meta">Customer: ${escapeHtml(o.customer_name)} · Status: ${escapeHtml(o.status)} ${o.start_date ? `· Started ${escapeHtml(o.start_date)}` : ''}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                      <strong>${escapeHtml(o.price)}</strong>
                      ${o.status_code === 'PENDING' ? `<button type="button" class="btn-neon-sm" data-order-act="approve" data-order-id="${o.order_id}">Approve</button><button type="button" class="btn-outline-sm" data-order-act="reject" data-order-id="${o.order_id}">Reject</button>` : ''}
                      ${o.status_code === 'APPROVED' || o.status_code === 'CONFIRMED' ? `<button type="button" class="btn-outline-sm" data-order-act="dispatch" data-order-id="${o.order_id}">Dispatch</button>` : ''}
                      ${o.status_code === 'APPROVED' || o.status_code === 'DISPATCHED' || o.status_code === 'CONFIRMED' ? `<button type="button" class="btn-neon-sm" data-order-act="deliver" data-order-id="${o.order_id}">Confirm Delivery</button>` : ''}
                      ${o.status_code === 'ACTIVE' || o.status_code === 'RETURN_REQUESTED' ? `<button type="button" class="btn-neon-sm" data-order-act="complete" data-order-id="${o.order_id}">Complete &amp; Refund Deposit</button>` : ''}
                    </div>
                  </div>
                `)
                .join('')
        }
      `;
      return;
    }

    if (activeTab === 'messages') {
      if (chatLoadError) {
        panelBody.innerHTML = `
          <div class="status-banner status-banner--error">${escapeHtml(chatLoadError)}</div>
          <div><button type="button" class="btn-outline-sm" id="retry-chat-load-btn">Retry loading chats</button></div>
        `;
        document.getElementById('retry-chat-load-btn')?.addEventListener('click', () => {
          refreshAccountData().then(renderTab);
        });
        return;
      }
      if (chatThreads.length === 0) {
        panelBody.innerHTML = `
          <p class="body-muted">No conversations yet. Open any device and click "Chat with owner" or "Negotiate" to start messaging.</p>
          <div><a href="./products.html" class="btn-outline-sm">Browse devices</a></div>
        `;
        return;
      }

      function computeThreadsSig(list) {
        return (list || [])
          .map((t) => `${t.thread_id}:${t.unread_count}:${(t.messages || []).map((m) => `${m.message_id}-${m.offer_status}-${m.accepted_order_id || ''}`).join(',')}`)
          .join('|');
      }

      const renterThreads = chatThreads.filter((t) => t.perspective !== 'owner');
      const ownerThreads = chatThreads.filter((t) => t.perspective === 'owner');
      const visibleThreads =
        activeChatFilter === 'renter'
          ? renterThreads
          : activeChatFilter === 'owner'
            ? ownerThreads
            : chatThreads;

      const activeThread =
        visibleThreads.find((t) => t.thread_id === activeThreadId) ||
        visibleThreads[0] ||
        chatThreads[0];
      activeThreadId = activeThread.thread_id;

      const buildChatSidebarHtml = (threads, currentThread) => {
        const rList = threads.filter((t) => t.perspective !== 'owner');
        const oList = threads.filter((t) => t.perspective === 'owner');
        const vis =
          activeChatFilter === 'renter' ? rList : activeChatFilter === 'owner' ? oList : threads;
        const renderBtn = (t) => `
          <button type="button" class="chat-thread-btn${t.thread_id === currentThread.thread_id ? ' chat-thread-btn--active' : ''}" data-chat-thread="${escapeHtml(t.thread_id)}">
            <img src="${escapeHtml(sanitizeUrl(t.device_image || './assets/product-macbook-air.png'))}" alt="${escapeHtml(t.device_title)}" class="chat-thread-btn__thumb" />
            <div class="chat-thread-btn__body">
              <div class="chat-thread-btn__top">
                <strong style="font-size:13px">${escapeHtml(t.peer_name)}</strong>
                ${t.unread_count > 0 ? `<span class="chat-unread-pill">${t.unread_count}</span>` : `<span class="body-muted-sm" style="font-size:11px">${escapeHtml(formatMsgTimestamp(t.last_activity))}</span>`}
              </div>
              <div style="font-size:12px;font-weight:600">${escapeHtml(t.device_title)}</div>
              <div class="chat-thread-btn__preview">${escapeHtml(t.last_message || '')}</div>
            </div>
          </button>
        `;
        if (activeChatFilter === 'all') {
          return `
            <p class="eyebrow" style="margin-top:2px">Renting / Buying (${rList.length})</p>
            ${rList.length ? rList.map(renderBtn).join('') : '<p class="body-muted-sm">No renter or buyer chats yet.</p>'}
            <p class="eyebrow" style="margin-top:10px">Rented Out / Selling (${oList.length})</p>
            ${oList.length ? oList.map(renderBtn).join('') : '<p class="body-muted-sm">No incoming inquiries on your listings yet.</p>'}
          `;
        }
        return vis.length ? vis.map(renderBtn).join('') : '<p class="body-muted-sm">No conversations in this section yet.</p>';
      };

      const sidebarHtml = buildChatSidebarHtml(chatThreads, activeThread);
      window.__rentitLastChatSig = computeThreadsSig(chatThreads);

      const defaultOfferRate = activeThread.device_daily_rate
        ? Math.max(25, Math.round(Number(activeThread.device_daily_rate) * 0.85))
        : 150;

      panelBody.innerHTML = `
        <div class="account-tabs" style="margin-bottom:6px" role="tablist" aria-label="Chat sections">
          <button type="button" class="account-tab-btn${activeChatFilter === 'all' ? ' account-tab-btn--active' : ''}" data-chat-filter="all">All (${chatThreads.length})</button>
          <button type="button" class="account-tab-btn${activeChatFilter === 'renter' ? ' account-tab-btn--active' : ''}" data-chat-filter="renter">Renting / Buying (${renterThreads.length})</button>
          <button type="button" class="account-tab-btn${activeChatFilter === 'owner' ? ' account-tab-btn--active' : ''}" data-chat-filter="owner">Rented Out / Selling (${ownerThreads.length})</button>
        </div>
        <div class="chat-layout">
          <div class="chat-threads">
            ${sidebarHtml}
          </div>
          <div class="chat-panel">
            <div class="chat-header">
              <div class="chat-header__left">
                <img src="${escapeHtml(sanitizeUrl(activeThread.device_image || './assets/product-macbook-air.png'))}" alt="${escapeHtml(activeThread.device_title)}" class="chat-header__thumb" />
                <div>
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <strong>${escapeHtml(activeThread.device_title)}</strong>
                    ${activeThread.device_daily_rate ? `<span class="pill-badge">${escapeHtml(formatInr(activeThread.device_daily_rate))}/day</span>` : ''}
                  </div>
                  <div class="body-muted-sm">
                    With <strong>${escapeHtml(activeThread.peer_name)}</strong> (${escapeHtml(activeThread.counterpart_role)}) · ${escapeHtml(activeThread.peer_location || 'India')}
                  </div>
                </div>
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                ${
                  activeThread.active_accepted_offer && activeThread.perspective !== 'owner'
                    ? `<button type="button" class="btn-neon-sm" data-place-offer-order="${activeThread.active_accepted_offer.message_id}">Rent at ${escapeHtml(formatInr(activeThread.active_accepted_offer.proposed_daily_rate))}/d</button>`
                    : ''
                }
                ${activeThread.device_slug ? `<a href="./device.html?id=${encodeURIComponent(activeThread.device_slug)}" class="btn-outline-sm">View listing</a>` : ''}
              </div>
            </div>

            <div id="account-chat-messages" class="chat-messages">
              ${
                activeThread.messages.length
                  ? activeThread.messages.map((m) => renderTimelineMessageHtml(m, activeThread)).join('')
                  : '<p class="body-muted-sm">Conversation started. Say hello or propose a rental price below.</p>'
              }
            </div>

            <form id="account-chat-reply-form" class="chat-composer" novalidate>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <button type="button" id="toggle-chat-offer-btn" class="btn-outline-sm" style="padding:5px 10px;font-size:12px">
                  ${showOfferComposer ? '− Hide price offer' : '+ Propose rental price'}
                </button>
                <span id="chat-send-status" class="body-muted-sm">${escapeHtml(chatSendState)}</span>
              </div>
              <div id="chat-composer-offer-row" class="chat-composer__offer-row"${showOfferComposer ? '' : ' hidden'}>
                <label class="form-label" for="account-chat-offer-rate" style="margin:0;font-size:12px">Proposed rate (₹/day)</label>
                <input id="account-chat-offer-rate" type="number" min="1" step="1" class="form-input" style="width:120px" value="${showOfferComposer ? defaultOfferRate : ''}" placeholder="e.g. ${defaultOfferRate}" />
                <label class="form-label" for="account-chat-offer-days" style="margin:0;font-size:12px">Days</label>
                <input id="account-chat-offer-days" type="number" min="15" max="180" class="form-input" style="width:82px" value="15" />
              </div>
              <div class="chat-composer__input-row">
                <textarea id="account-chat-reply-input" class="chat-composer__textarea" rows="1" placeholder="Write a message... (Enter to send, Shift+Enter for new line)"></textarea>
                <button type="submit" id="account-chat-send-btn" class="btn-neon-sm">Send</button>
              </div>
            </form>
            <div id="account-chat-err" class="status-banner status-banner--error" hidden></div>
          </div>
        </div>
      `;

      const msgBox = document.getElementById('account-chat-messages');
      if (msgBox) {
        if (highlightMsgId) {
          const targetEl = msgBox.querySelector(`[data-msg-id="${highlightMsgId}"]`);
          if (targetEl) {
            targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
          } else {
            msgBox.scrollTop = msgBox.scrollHeight;
          }
          highlightMsgId = null;
        } else {
          msgBox.scrollTop = msgBox.scrollHeight;
        }
      }

      document.getElementById('toggle-chat-offer-btn')?.addEventListener('click', () => {
        showOfferComposer = !showOfferComposer;
        const row = document.getElementById('chat-composer-offer-row');
        const btn = document.getElementById('toggle-chat-offer-btn');
        if (row) row.hidden = !showOfferComposer;
        if (btn) btn.textContent = showOfferComposer ? '− Hide price offer' : '+ Propose rental price';
        if (showOfferComposer) document.getElementById('account-chat-offer-rate')?.focus();
      });

      const replyTextarea = document.getElementById('account-chat-reply-input');
      replyTextarea?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey) {
          ev.preventDefault();
          document.getElementById('account-chat-reply-form')?.requestSubmit();
        }
      });
      return;
    }

    const items = activityState[activeTab] || [];
    if (items.length === 0) {
      panelBody.innerHTML = `
        <p class="body-muted">No items in ${escapeHtml((TAB_TITLES[activeTab] || 'account').toLowerCase())} yet.</p>
        <div><a href="./products.html" class="btn-outline-sm">Browse devices</a></div>
      `;
      return;
    }

    panelBody.innerHTML =
      items
        .map(
          (item, idx) => `
          <div class="account-item-row${activeTab === 'notifications' && item.is_read === false ? ' account-item-row--unread' : ''}${activeTab === 'notifications' && item.conversation_id ? ' account-item-row--clickable' : ''}"${activeTab === 'notifications' && item.conversation_id ? ` data-notif-conv="${item.conversation_id}" data-notif-msg="${item.message_id || ''}" data-notif-id="${item.notification_id || ''}"` : ''}>
            <div>
              <div class="account-item-row__title">${escapeHtml(item.name)}</div>
              <div class="account-item-row__meta">
                ${escapeHtml(item.status)} · ${escapeHtml(item.date)}
                ${item.deposit > 0 ? ` · Deposit: ${escapeHtml(formatInr(item.deposit))}` : ''}
                ${item.deposit_refunded > 0 ? ` · Refunded: ${escapeHtml(formatInr(item.deposit_refunded))}` : ''}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>${escapeHtml(item.price)}</strong>
              ${activeTab === 'notifications' && item.conversation_id ? `<button type="button" class="btn-neon-sm" data-notif-conv="${item.conversation_id}" data-notif-msg="${item.message_id || ''}" data-notif-id="${item.notification_id || ''}">Open chat</button>` : ''}
              ${activeTab === 'wishlist' && item.id ? `<button type="button" class="btn-neon-sm" data-wishlist-cart="${escapeHtml(item.id)}">+ Cart</button>` : ''}
              ${activeTab === 'rentals' && (item.status_code === 'PENDING' || item.status_code === 'APPROVED') ? `<button type="button" class="btn-outline-sm" data-order-act="cancel" data-order-id="${item.order_id}">Cancel</button>` : ''}
              ${(activeTab === 'rentals' && (item.status_code === 'APPROVED' || item.status_code === 'DISPATCHED')) ? `<button type="button" class="btn-neon-sm" data-order-act="deliver" data-order-id="${item.order_id}">Confirm delivery</button>` : ''}
              ${(activeTab === 'rentals' && item.status_code === 'ACTIVE') || (activeTab === 'orders' && item.status_code === 'COMPLETED') ? `<button type="button" class="btn-outline-sm" data-order-return="${item.order_id}" data-order-type="${activeTab}">Request return</button>` : ''}
              ${item.id ? `<a href="./device.html?id=${encodeURIComponent(item.id)}" class="btn-outline-sm">Details</a>` : ''}
              ${activeTab === 'wishlist' || activeTab === 'notifications' ? `<button type="button" class="btn-outline-sm" data-remove-idx="${idx}" data-remove-id="${escapeHtml(item.id || '')}">Remove</button>` : ''}
            </div>
          </div>
        `
        )
        .join('');
  }

  panelBody?.addEventListener('submit', async (e) => {
    if (e.target.id === 'wallet-add-form') {
      e.preventDefault();
      const amtInput = document.getElementById('wallet-topup-amount');
      const addErr = document.getElementById('wallet-add-err');
      if (addErr) addErr.hidden = true;
      const amount = Number(amtInput?.value || 0);
      if (!Number.isFinite(amount) || amount < 100 || amount > 100000) {
        if (addErr) {
          addErr.textContent = 'Enter a valid amount between ₹100 and ₹1,00,000.';
          addErr.hidden = false;
        }
        return;
      }
      if (!getApiBase()) {
        if (addErr) {
          addErr.textContent = 'Wallet payment checkout requires the Django backend server (http://127.0.0.1:8000).';
          addErr.hidden = false;
        }
        return;
      }
      activeGatewayOrderId = null;
      if (walletSummary) walletSummary.textContent = `Top-up amount: ${formatInr(amount)}. Choose your payment method below to complete verification.`;
      if (walletErr) walletErr.hidden = true;
      if (walletModal) {
        walletModal.dataset.amount = String(amount);
        walletModal.hidden = false;
      }
      return;
    }

    if (e.target.id === 'account-chat-reply-form') {
      e.preventDefault();
      const activeThread = chatThreads.find((t) => t.thread_id === activeThreadId) || chatThreads[0];
      const inp = document.getElementById('account-chat-reply-input');
      const offerRateInp = document.getElementById('account-chat-offer-rate');
      const offerDaysInp = document.getElementById('account-chat-offer-days');
      const sendBtn = document.getElementById('account-chat-send-btn');
      const errEl = document.getElementById('account-chat-err');
      if (errEl) errEl.hidden = true;
      const body = inp?.value.trim() || '';
      const offerVal = showOfferComposer ? (offerRateInp?.value.trim() || '') : '';
      const daysVal = showOfferComposer ? (offerDaysInp?.value.trim() || '15') : '';
      if (!activeThread || (!body && !offerVal)) return;
      if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.textContent = 'Sending...';
      }
      chatSendState = 'Sending...';
      try {
        await apiRequest('/api/chat/send', {
          method: 'POST',
          body: JSON.stringify({
            conversation_id: activeThread.conversation_id,
            recipient_id: activeThread.peer_id,
            device: activeThread.device_slug,
            body,
            ...(offerVal ? { proposed_daily_rate: Number(offerVal), rental_days: Number(daysVal || 15) } : {}),
          }),
        });
        showOfferComposer = false;
        chatSendState = 'Sent ✓';
        await refreshAccountData();
        renderTab();
      } catch (err) {
        chatSendState = 'Failed';
        if (sendBtn) {
          sendBtn.disabled = false;
          sendBtn.textContent = 'Send';
        }
        if (errEl) {
          errEl.textContent = err.message || 'Could not send message.';
          errEl.hidden = false;
        }
      }
      return;
    }

    if (e.target.id === 'profile-settings-form') {
      e.preventDefault();
      const name = document.getElementById('prof-name')?.value.trim() || '';
      const phone = document.getElementById('prof-phone')?.value.trim() || '';
      const address = document.getElementById('prof-address')?.value.trim() || '';
      const st = document.getElementById('prof-status');
      const er = document.getElementById('prof-error');
      if (st) st.hidden = true;
      if (er) er.hidden = true;
      try {
        if (getApiBase()) {
          const res = await apiRequest('/api/auth/me', {
            method: 'PATCH',
            body: JSON.stringify({ name, phone, address }),
          });
          profileData = res.user || res;
          saveSession(profileData.name, profileData.email, profileData.role, profileData.wallet_balance);
          updateAuthNavigation();
        } else {
          saveSession(name, session.email, session.role);
        }
        if (st) {
          st.textContent = 'Profile settings saved.';
          st.hidden = false;
        }
      } catch (err) {
        if (er) {
          er.textContent = err.message || 'Could not save profile.';
          er.hidden = false;
        }
      }
    }
  });

  async function processWalletPayment(outcome) {
    if (!walletModal || !getApiBase()) return;
    const amount = Number(walletModal.dataset.amount || 0);
    const method = walletMethodSel?.value || 'UPI';
    if (walletErr) walletErr.hidden = true;
    walletConfirmBtn.disabled = true;
    walletFailBtn.disabled = true;
    try {
      const initRes = await apiRequest('/api/wallet/topup/initiate', {
        method: 'POST',
        body: JSON.stringify({ amount, payment_method: method }),
      });
      activeGatewayOrderId = initRes.gateway_order_id;
      const confRes = await apiRequest('/api/wallet/topup/confirm', {
        method: 'POST',
        body: JSON.stringify({ gateway_order_id: activeGatewayOrderId, outcome }),
      });
      walletModal.hidden = true;
      await refreshAccountData();
      updateAuthNavigation();
      renderTab();
      showSiteToast(confRes.message || 'Wallet updated.');
    } catch (err) {
      await refreshAccountData();
      renderTab();
      if (walletErr) {
        walletErr.textContent = err.message || 'Payment verification failed.';
        walletErr.hidden = false;
      }
    } finally {
      walletConfirmBtn.disabled = false;
      walletFailBtn.disabled = false;
    }
  }

  walletConfirmBtn?.addEventListener('click', () => processWalletPayment('SUCCESS'));
  walletFailBtn?.addEventListener('click', () => processWalletPayment('FAILED'));
  walletCancelBtn?.addEventListener('click', () => {
    if (walletModal) walletModal.hidden = true;
  });

  panelBody?.addEventListener('click', async (e) => {
    const chatFilterBtn = e.target.closest('[data-chat-filter]');
    if (chatFilterBtn) {
      activeChatFilter = chatFilterBtn.dataset.chatFilter || 'all';
      renderTab();
      return;
    }

    const threadBtn = e.target.closest('[data-chat-thread]');
    if (threadBtn) {
      activeThreadId = threadBtn.dataset.chatThread;
      const th = chatThreads.find((t) => t.thread_id === activeThreadId);
      if (th && th.unread_count > 0 && getApiBase()) {
        th.unread_count = 0;
        apiRequest('/api/chat/read', {
          method: 'POST',
          body: JSON.stringify({ conversation_id: th.conversation_id, peer_id: th.peer_id, device_slug: th.device_slug }),
        }).catch(() => null);
      }
      renderTab();
      return;
    }

    const toggleCounter = e.target.closest('[data-toggle-counter]');
    if (toggleCounter) {
      const formEl = document.getElementById(`counter-form-${toggleCounter.dataset.toggleCounter}`);
      if (formEl) {
        formEl.hidden = !formEl.hidden;
        if (!formEl.hidden) document.getElementById(`counter-price-${toggleCounter.dataset.toggleCounter}`)?.focus();
      }
      return;
    }

    const offerActionBtn = e.target.closest('[data-offer-action]');
    if (offerActionBtn && getApiBase()) {
      const msgId = Number(offerActionBtn.dataset.msgId);
      const action = offerActionBtn.dataset.offerAction;
      if (!msgId || !action) return;
      offerActionBtn.disabled = true;
      try {
        await apiRequest('/api/chat/respond-offer', {
          method: 'POST',
          body: JSON.stringify({ message_id: msgId, action }),
        });
        await refreshAccountData();
        renderTab();
        showSiteToast(action === 'accept' ? 'Offer accepted!' : 'Offer declined.');
      } catch (err) {
        offerActionBtn.disabled = false;
        showSiteToast(err.message || 'Could not update offer.');
      }
      return;
    }

    const counterSubmitBtn = e.target.closest('[data-counter-submit]');
    if (counterSubmitBtn && getApiBase()) {
      const msgId = Number(counterSubmitBtn.dataset.counterSubmit);
      const priceInp = document.getElementById(`counter-price-${msgId}`);
      const price = Number(priceInp?.value || 0);
      if (!msgId || !Number.isFinite(price) || price < 1) {
        showSiteToast('Enter a valid counteroffer daily rate.');
        return;
      }
      counterSubmitBtn.disabled = true;
      try {
        await apiRequest('/api/chat/respond-offer', {
          method: 'POST',
          body: JSON.stringify({ message_id: msgId, action: 'counteroffer', counter_price: price }),
        });
        await refreshAccountData();
        renderTab();
        showSiteToast(`Counteroffer of ${formatInr(price)}/day sent.`);
      } catch (err) {
        counterSubmitBtn.disabled = false;
        showSiteToast(err.message || 'Could not send counteroffer.');
      }
      return;
    }

    const placeOrderBtn = e.target.closest('[data-place-offer-order]');
    if (placeOrderBtn && getApiBase()) {
      const msgId = Number(placeOrderBtn.dataset.placeOfferOrder);
      if (!msgId) return;
      placeOrderBtn.disabled = true;
      try {
        const res = await apiRequest('/api/chat/place-order', {
          method: 'POST',
          body: JSON.stringify({ message_id: msgId, duration_days: 15 }),
        });
        await syncProductsFromBackend();
        await refreshAccountData();
        activeTab = 'rentals';
        renderTab();
        showSiteToast(res.message || 'Rental order placed at agreed rate!');
      } catch (err) {
        placeOrderBtn.disabled = false;
        showSiteToast(err.message || 'Could not place order.');
      }
      return;
    }

    const notifOpenEl = e.target.closest('[data-notif-conv]');
    if (notifOpenEl && !e.target.closest('a, [data-remove-idx]')) {
      const convId = notifOpenEl.dataset.notifConv;
      const msgId = notifOpenEl.dataset.notifMsg;
      const notifId = notifOpenEl.dataset.notifId;
      if (convId) {
        if (notifId && getApiBase()) {
          apiRequest('/api/account/notifications/read', {
            method: 'POST',
            body: JSON.stringify({ notification_id: Number(notifId) }),
          }).catch(() => null);
        }
        activeTab = 'messages';
        activeThreadId = `conv-${convId}`;
        highlightMsgId = msgId ? Number(msgId) : null;
        try {
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('tab', 'messages');
          nextUrl.searchParams.set('conv', convId);
          window.history.replaceState(null, '', nextUrl.toString());
        } catch {
          // Ignore
        }
        await refreshAccountData();
        renderTab();
      }
      return;
    }

    const jump = e.target.closest('[data-jump-tab]');
    if (jump) {
      activeTab = jump.dataset.jumpTab;
      renderTab();
      return;
    }

    const delBtn = e.target.closest('[data-delete-listing]');
    if (delBtn) {
      const id = delBtn.dataset.deleteListing;
      const name = delBtn.dataset.listingName || id;
      openConfirmModal(
        'Delete listing?',
        `Delete "${name}"? Its category will remain intact. Active bookings cannot be deleted.`,
        async () => {
          try {
            if (getApiBase()) {
              await apiRequest(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
              await syncProductsFromBackend();
              await refreshAccountData();
            } else {
              const cat = getProducts(true).filter((p) => p.id !== id);
              safeStorageSet(PRODUCTS_KEY, cat);
              activityState.listings = activityState.listings.filter((l) => l.id !== id);
              safeStorageSet(ACCOUNT_KEY, activityState);
            }
            renderTab();
            showSiteToast(`Deleted "${name}". Category remains available.`);
          } catch (err) {
            showSiteToast(err.message || 'Could not delete listing.');
          }
        }
      );
      return;
    }

    const ordBtn = e.target.closest('[data-order-act]');
    if (ordBtn && getApiBase()) {
      const orderId = ordBtn.dataset.orderId;
      const action = ordBtn.dataset.orderAct;
      try {
        await apiRequest(`/api/orders/${orderId}/${action}`, { method: 'POST', body: '{}' });
        await refreshAccountData();
        renderTab();
        showSiteToast(`Order #${orderId} updated (${action}).`);
      } catch (err) {
        showSiteToast(err.message || 'Action failed.');
      }
      return;
    }

    const retBtn = e.target.closest('[data-order-return]');
    if (retBtn && getApiBase()) {
      const orderId = retBtn.dataset.orderReturn;
      const reason =
        retBtn.dataset.orderType === 'orders'
          ? 'Product not as described — return requested'
          : 'Rental period complete — returning device';
      try {
        await apiRequest(`/api/orders/${orderId}/request-return`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        await refreshAccountData();
        renderTab();
        showSiteToast(`Return requested for Order #${orderId}.`);
      } catch (err) {
        showSiteToast(err.message || 'Could not request return.');
      }
      return;
    }

    const wishCartBtn = e.target.closest('[data-wishlist-cart]');
    if (wishCartBtn) {
      const prod = getProducts(false).find((p) => p.id === wishCartBtn.dataset.wishlistCart);
      if (prod) {
        addToCart(prod.id, 'rent', DEFAULT_MIN_DAYS);
        showSiteToast(`Added "${prod.name}" (15d) to cart.`);
      }
      return;
    }

    const rmBtn = e.target.closest('[data-remove-idx]');
    if (rmBtn) {
      const idx = Number(rmBtn.dataset.removeIdx);
      const refId = rmBtn.dataset.removeId;
      if (activeTab === 'wishlist' && getApiBase() && refId) {
        await apiRequest(`/api/account/wishlist/${encodeURIComponent(refId)}`, { method: 'DELETE' }).catch(() => null);
        await refreshAccountData();
      } else {
        if (Array.isArray(activityState[activeTab]) && idx >= 0 && idx < activityState[activeTab].length) {
          activityState[activeTab].splice(idx, 1);
          safeStorageSet(ACCOUNT_KEY, activityState);
        }
      }
      renderTab();
    }
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.accountTab || 'dashboard';
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('tab', activeTab);
        window.history.replaceState(null, '', nextUrl.toString());
      } catch {
        // Ignore history API issues
      }
      renderTab();
      if (activeTab === 'messages') {
        refreshAccountData().then(renderTab);
      }
    });
  });

  renderTab();
  refreshAccountData().then(renderTab);

  // Live incremental chatbox sync (~3s interval when Messages tab & window are visible — safe for Render Free Tier)
  let liveChatInFlight = false;
  async function syncLiveChatMessages() {
    if (liveChatInFlight || activeTab !== 'messages' || !getApiBase() || document.hidden) return;
    liveChatInFlight = true;
    try {
      const chatRes = await apiRequest('/api/chat/threads', { method: 'GET' });
      if (!chatRes || !Array.isArray(chatRes.threads)) return;
      const incoming = chatRes.threads;
      const nextSig = incoming
        .map((t) => `${t.thread_id}:${t.unread_count}:${(t.messages || []).map((m) => `${m.message_id}-${m.offer_status}-${m.accepted_order_id || ''}`).join(',')}`)
        .join('|');
      if (nextSig === window.__rentitLastChatSig) return;

      const prevCount = chatThreads.length;
      chatThreads = incoming;
      window.__rentitLastChatSig = nextSig;

      const msgBox = document.getElementById('account-chat-messages');
      if (!msgBox || prevCount === 0) {
        renderTab();
        return;
      }

      const curThread = chatThreads.find((t) => t.thread_id === activeThreadId) || chatThreads[0];
      if (!curThread) return;
      activeThreadId = curThread.thread_id;

      // Avoid wiping out an active inline counteroffer input if the user is typing inside one
      const openCounter = msgBox.querySelector('[id^="counter-form-"]:not([hidden])');
      if (!openCounter) {
        const nearBottom = msgBox.scrollHeight - msgBox.scrollTop - msgBox.clientHeight < 64;
        msgBox.innerHTML = curThread.messages.length
          ? curThread.messages.map((m) => renderTimelineMessageHtml(m, curThread)).join('')
          : '<p class="body-muted-sm">Conversation started. Say hello or propose a rental price below.</p>';
        if (nearBottom) msgBox.scrollTop = msgBox.scrollHeight;
      }

      const sidebarEl = panelBody?.querySelector('.chat-threads');
      if (sidebarEl) {
        const rList = chatThreads.filter((t) => t.perspective !== 'owner');
        const oList = chatThreads.filter((t) => t.perspective === 'owner');
        const vis = activeChatFilter === 'renter' ? rList : activeChatFilter === 'owner' ? oList : chatThreads;
        const renderBtn = (t) => `
          <button type="button" class="chat-thread-btn${t.thread_id === curThread.thread_id ? ' chat-thread-btn--active' : ''}" data-chat-thread="${escapeHtml(t.thread_id)}">
            <img src="${escapeHtml(sanitizeUrl(t.device_image || './assets/product-macbook-air.png'))}" alt="${escapeHtml(t.device_title)}" class="chat-thread-btn__thumb" />
            <div class="chat-thread-btn__body">
              <div class="chat-thread-btn__top">
                <strong style="font-size:13px">${escapeHtml(t.peer_name)}</strong>
                ${t.unread_count > 0 ? `<span class="chat-unread-pill">${t.unread_count}</span>` : `<span class="body-muted-sm" style="font-size:11px">${escapeHtml(formatMsgTimestamp(t.last_activity))}</span>`}
              </div>
              <div style="font-size:12px;font-weight:600">${escapeHtml(t.device_title)}</div>
              <div class="chat-thread-btn__preview">${escapeHtml(t.last_message || '')}</div>
            </div>
          </button>
        `;
        sidebarEl.innerHTML =
          activeChatFilter === 'all'
            ? `<p class="eyebrow" style="margin-top:2px">Renting / Buying (${rList.length})</p>${rList.length ? rList.map(renderBtn).join('') : '<p class="body-muted-sm">No renter or buyer chats yet.</p>'}<p class="eyebrow" style="margin-top:10px">Rented Out / Selling (${oList.length})</p>${oList.length ? oList.map(renderBtn).join('') : '<p class="body-muted-sm">No incoming inquiries on your listings yet.</p>'}`
            : vis.length
              ? vis.map(renderBtn).join('')
              : '<p class="body-muted-sm">No conversations in this section yet.</p>';
      }

      if (curThread.unread_count > 0) {
        curThread.unread_count = 0;
        apiRequest('/api/chat/read', {
          method: 'POST',
          body: JSON.stringify({ conversation_id: curThread.conversation_id }),
        }).catch(() => null);
      }
    } catch {
      // Silent retry on next poll interval
    } finally {
      liveChatInFlight = false;
    }
  }

  setInterval(syncLiveChatMessages, 3000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && activeTab === 'messages') syncLiveChatMessages();
  });
}

// 11. Help & Support Page
function initHelpPage() {
  const faqSearch = document.getElementById('faq-search');
  faqSearch?.addEventListener('input', () => {
    const q = faqSearch.value.trim().toLowerCase();
    document.querySelectorAll('#faq-list .faq-item').forEach((item) => {
      item.hidden = Boolean(q && !item.textContent.toLowerCase().includes(q));
    });
  });

  const form = document.getElementById('support-form');
  if (!form) return;
  const errEl = document.getElementById('support-error');
  const statusEl = document.getElementById('support-status');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (errEl) errEl.hidden = true;
    if (statusEl) statusEl.hidden = true;

    const name = document.getElementById('sup-name').value.trim();
    const email = document.getElementById('sup-email').value.trim();
    const topic = document.getElementById('sup-topic').value;
    const message = document.getElementById('sup-msg').value.trim();

    if (!name || !email || !message) {
      if (errEl) {
        errEl.textContent = 'Enter your name, email, and message.';
        errEl.hidden = false;
      }
      return;
    }

    if (getApiBase()) {
      try {
        await apiRequest('/api/support', {
          method: 'POST',
          body: JSON.stringify({ name, email, topic, message }),
        });
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message || 'Could not send message.';
          errEl.hidden = false;
        }
        return;
      }
    }

    if (statusEl) {
      statusEl.textContent = `Message received under "${topic}". We will reply to ${email}.`;
      statusEl.hidden = false;
    }
    form.reset();
  });
}

function initSiteFooter() {
  const shell = document.querySelector('.page-shell');
  if (!shell || shell.querySelector('.auth-stage') || document.getElementById('site-footer')) return;

  const footer = document.createElement('footer');
  footer.id = 'site-footer';
  footer.className = 'site-footer';
  renderFooterContent(footer);
  shell.appendChild(footer);
}

window.RentitStore = Object.freeze({
  PRODUCTS_KEY,
  SITE_CONFIG_KEY,
  CATEGORY_LABELS,
  CATEGORY_COMPARE_SCHEMA,
  DEFAULT_PRODUCTS,
  DEFAULT_SITE_CONFIG,
  DEFAULT_MIN_DAYS,
  DEFAULT_MAX_DAYS,
  getApiBase,
  apiRequest,
  getProducts,
  getSiteConfig,
  getSession,
  saveSession,
  clearSession,
  isAdminRole,
  formatInr,
  escapeHtml,
  sanitizeUrl,
  safeJsonParse,
  safeStorageGet,
  safeStorageSet,
  normalizeProduct,
  normalizeSiteConfig,
  normalizeCategory,
  calculateRecommendedPricing,
  calculateRentalQuote,
  getCompareIds,
  toggleCompareId,
});

document.addEventListener('DOMContentLoaded', () => {
  applySiteConfig(getSiteConfig());
  if (getApiBase()) {
    syncSiteConfigFromBackend().then(applySiteConfig);
    syncAuthSessionWithBackend();
  }
  initHeaderSession();
  initSiteFooter();
  initHomePage();
  initLoginPage();
  initRegisterPage();
  initProductsPage();
  initDevicePage();
  initListDevicePage();
  initAccountPage();
  initHelpPage();
  initCartPage();
  initComparePage();
  initOffersPage();
});
