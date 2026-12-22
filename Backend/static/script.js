// Storefront runtime, security helpers & Django backend adapter for RentIT
window.RENTIT_CONFIG = Object.freeze({
  apiBase: window.location.origin,
});

const SESSION_KEY = 'rentit_demo_user';
const PRODUCTS_KEY = 'rentit_catalog_v1';
const SITE_CONFIG_KEY = 'rentit_site_config_v1';
const CART_KEY = 'rentit_cart_v1';
const COMPARE_KEY = 'rentit_compare_v1';

const CATEGORY_LABELS = Object.freeze({
  laptops: 'LAPTOPS',
  projectors: 'PROJECTORS',
  cameras: 'CAMERAS',
  'gaming-consoles': 'GAMING CONSOLES',
});

const PROMO_RATES = Object.freeze({
  RENT10: 0.1,
  WEEKEND15: 0.15,
});

const HOW_STEP_DETAILS = [
  'Filter laptops, cameras, projectors, and consoles by daily ₹ rate or compare specs side-by-side before booking.',
  'Choose your rental start date, duration, and pickup or courier handoff right inside your rental cart.',
  'Pick up or receive verified gear, use it for your project or game night, and return it smoothly when done.',
];

const CURATED_BUNDLES = [
  {
    id: 'creator-studio-kit',
    title: 'Creator Studio Kit',
    subtitle: 'Full-frame camera + lightweight editing laptop.',
    discount: 0.15,
    itemIds: ['sony-a7-iv', 'macbook-air-m3'],
  },
  {
    id: 'movie-night-bundle',
    title: 'Movie Night Bundle',
    subtitle: 'Full HD projector paired with a PlayStation 5.',
    discount: 0.2,
    itemIds: ['epson-home-cinema-1080', 'playstation-5'],
  },
  {
    id: 'remote-work-kit',
    title: 'Remote Work & Pitch Kit',
    subtitle: 'Business ThinkPad + portable capsule projector.',
    discount: 0.12,
    itemIds: ['thinkpad-x1-carbon-gen12', 'anker-nebula-capsule-3'],
  },
];

const DEFAULT_PRODUCTS = [];

const DEFAULT_SITE_CONFIG = {
  maintenanceMode: false,
  maintenanceMessage: 'Scheduled storefront maintenance in progress.',
  brand: {
    wordmark: 'rentIT',
    headerCta: 'Browse rentals',
  },
  home: {
    heroBadge: 'TECH RENTALS',
    heroTitle1: 'Rent the tech',
    heroTitle2: 'you need.',
    heroSubtitle:
      'A laptop for work, a camera for your next shoot, or a PS5 for game night. Get the gear without buying it outright.',
    heroImage: './assets/hero-gear.png',
    guestNote: 'Browse without an account. Sign in to manage rentals or list a device.',
    catEyebrow: 'SHOP BY CATEGORY',
    catTitle: 'Find your next rental.',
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
    howEyebrow: 'HOW IT WORKS',
    howStep0: 'Choose your gear',
    howStep1: 'Pick your rental dates',
    howStep2: 'Use it, then return it',
    closingTitle: 'What do you need next?',
    closingSubtitle: 'Find gear for your next project, trip, or game night.',
    closingCta: 'Browse rentals',
  },
  productsPage: {
    eyebrow: 'MARKETPLACE / SEARCH',
    title: 'Products',
    subtitle: 'Browse projectors, laptops, cameras, and gaming consoles.',
    searchPlaceholder: 'Search by device or brand',
  },
  loginPage: {
    showcaseEyebrow: 'THE RELAY RENTAL COLLECTION',
    showcaseTitle: 'Laptops, cameras, and gaming consoles',
    cardEyebrow: 'YOUR RENTIT ACCOUNT',
    cardTitle: 'Welcome Back',
    cardSubtitle: 'Sign in to manage your rentals.',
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

function getCookie(name) {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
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
  const key = String(cat ?? '').trim().toLowerCase();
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

  return {
    id,
    device_id: raw.device_id ?? null,
    name,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    dailyRate,
    buyPrice: Number.isFinite(buyPrice) && buyPrice >= 0 ? buyPrice : 0,
    condition: String(raw.condition ?? 'Very good condition').trim() || 'Very good condition',
    shortSpec: String(raw.shortSpec ?? '').trim() || CATEGORY_LABELS[category],
    owner: String(raw.owner ?? 'RentIT Verified').trim() || 'RentIT Verified',
    rating: String(raw.rating ?? '★ 5.0 (1)').trim() || '★ 5.0 (1)',
    location: String(raw.location ?? 'India').trim() || 'India',
    image,
    gallery,
    specs,
    notes: String(raw.notes ?? '').trim(),
    published: raw.published !== false,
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
  return String(window.RENTIT_CONFIG?.apiBase ?? '').replace(/\/+$/, '');
}

async function apiRequest(path, options = {}) {
  const base = getApiBase();
  if (!base) return null;
  const method = (options.method || 'GET').toUpperCase();
  const extraHeaders = {};
  if (!['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)) {
    const csrf = getCookie('csrftoken');
    if (csrf) extraHeaders['X-CSRFToken'] = csrf;
  }
  const response = await fetch(`${base}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
      ...(options.headers || {}),
    },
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
  const rawList = Array.isArray(stored) ? stored : [];
  const normalized = rawList.map(normalizeProduct).filter(Boolean);
  return includeHidden ? normalized : normalized.filter((p) => p.published !== false);
}

async function syncProductsFromBackend() {
  if (!getApiBase()) return getProducts(false);
  try {
    const data = await apiRequest('/api/products', { method: 'GET' });
    if (Array.isArray(data)) {
      const normalized = data.map(normalizeProduct).filter(Boolean);
      safeStorageSet(PRODUCTS_KEY, normalized);
      return normalized.filter((p) => p.published !== false);
    }
  } catch {
    // Keep cached fallback if backend is temporarily unreachable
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
    // Keep cached fallback if backend is temporarily unreachable
  }
  return getSiteConfig();
}

function getSession() {
  const parsed = safeJsonParse(safeStorageGet(SESSION_KEY), null);
  if (!parsed || typeof parsed.email !== 'string' || !parsed.email.trim()) return null;
  const role = parsed.role === 'superadmin' || parsed.role === 'admin' ? parsed.role : 'user';
  const wallet = Number(parsed.wallet_balance);
  return {
    name: String(parsed.name || 'User').trim(),
    email: parsed.email.trim(),
    role,
    wallet_balance: Number.isFinite(wallet) && wallet >= 0 ? wallet : 0,
  };
}

function saveSession(name, email, role = 'user', walletBalance = null) {
  const safeRole = role === 'superadmin' || role === 'admin' ? role : 'user';
  const existing = getSession();
  const nextWallet =
    walletBalance !== null && Number.isFinite(Number(walletBalance))
      ? Number(walletBalance)
      : existing && existing.email === String(email || '').trim()
        ? existing.wallet_balance
        : 0;
  safeStorageSet(SESSION_KEY, {
    name: String(name || 'User').trim(),
    email: String(email || '').trim(),
    role: safeRole,
    wallet_balance: nextWallet,
  });
}

function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

// Cart & Compare Local Bag Helpers
function getCart() {
  const parsed = safeJsonParse(safeStorageGet(CART_KEY), null);
  return Array.isArray(parsed) ? parsed : [];
}

function saveCart(items) {
  safeStorageSet(CART_KEY, Array.isArray(items) ? items : []);
  updateCartBadge();
}

function addToCart(product, mode = 'rent', days = 3) {
  if (!product || !product.id) return;
  const items = getCart();
  const safeDays = Math.max(1, Math.min(30, Math.round(Number(days) || 3)));
  const existing = items.find((item) => item.id === product.id);
  if (existing) {
    existing.mode = mode;
    existing.days = safeDays;
    existing.name = product.name;
    existing.dailyRate = product.dailyRate;
    existing.buyPrice = product.buyPrice;
    existing.image = product.image;
  } else {
    items.push({
      id: product.id,
      name: product.name,
      categoryLabel: product.categoryLabel,
      dailyRate: product.dailyRate,
      buyPrice: product.buyPrice,
      image: product.image,
      mode: mode === 'buy' ? 'buy' : 'rent',
      days: safeDays,
    });
  }
  saveCart(items);
}

function updateCartBadge() {
  const badge = document.getElementById('nav-cart-badge');
  if (!badge) return;
  const count = getCart().length;
  badge.textContent = String(count);
  badge.hidden = count === 0;
}

function getCompareIds() {
  const parsed = safeJsonParse(safeStorageGet(COMPARE_KEY), null);
  return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
}

function saveCompareIds(ids) {
  safeStorageSet(COMPARE_KEY, (Array.isArray(ids) ? ids : []).filter(Boolean).slice(0, 3));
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
    if (isSignupOpen && (path === 'loginPage.cardTitle' || path === 'loginPage.cardSubtitle')) {
      return;
    }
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

  const guestNoteEl = document.getElementById('hero-guest-note');
  if (guestNoteEl && !getSession()) {
    guestNoteEl.innerHTML = `${escapeHtml(safeConfig.home.guestNote)} <a href="./login.html" id="hero-signin-btn" style="text-decoration: underline; color: var(--text-light)">Sign in</a>`;
  }
}

function applyHeaderSessionUI(session) {
  const profileBtn = document.getElementById('profile-menu-btn');
  const dropdown = document.getElementById('profile-dropdown');
  const profileName = document.getElementById('profile-name');
  const profileEmail = document.getElementById('profile-email');
  const heroSignInBtn = document.getElementById('hero-signin-btn');
  const heroGuestNote = document.getElementById('hero-guest-note');
  const authLinks = document.querySelectorAll('.auth-only');

  if (session) {
    authLinks.forEach((el) => {
      el.hidden = false;
    });
    if (profileBtn) profileBtn.classList.add('profile-menu-btn--signed-in');
    if (profileName) profileName.textContent = session.name;
    if (profileEmail) profileEmail.textContent = session.email;
    if (heroSignInBtn) heroSignInBtn.hidden = true;
    if (heroGuestNote) {
      heroGuestNote.textContent = `Signed in as ${session.name} (${session.email}).`;
    }
    if (dropdown && isAdminRole(session.role) && !document.getElementById('admin-console-link')) {
      const adminLink = document.createElement('a');
      adminLink.id = 'admin-console-link';
      adminLink.href = './admin.html';
      adminLink.className = 'profile-dropdown__item';
      adminLink.textContent = 'Admin console';
      const signOutBtn = document.getElementById('sign-out-btn');
      dropdown.insertBefore(adminLink, signOutBtn || null);
    }
  } else {
    authLinks.forEach((el) => {
      el.hidden = true;
    });
    if (profileBtn) profileBtn.classList.remove('profile-menu-btn--signed-in');
    if (heroSignInBtn) heroSignInBtn.hidden = false;
    document.getElementById('admin-console-link')?.remove();
  }
}

// 1. Shared Header & Auth State
async function initHeaderSession() {
  const session = getSession();
  const profileBtn = document.getElementById('profile-menu-btn');
  const dropdown = document.getElementById('profile-dropdown');
  const signOutBtn = document.getElementById('sign-out-btn');

  applyHeaderSessionUI(session);
  updateCartBadge();

  if (getApiBase()) {
    try {
      const res = await apiRequest('/api/auth/me', { method: 'GET' });
      const user = res?.user || res;
      if (user && user.email) {
        saveSession(user.name || 'User', user.email, user.role || 'user', user.wallet_balance);
        applyHeaderSessionUI(getSession());
      }
    } catch (err) {
      if (err && err.status === 401 && session) {
        clearSession();
        applyHeaderSessionUI(null);
      }
    }
  }

  if (profileBtn && profileBtn.tagName === 'BUTTON') {
    profileBtn.addEventListener('click', () => {
      if (!getSession()) {
        window.location.href = './login.html';
        return;
      }
      if (dropdown) dropdown.hidden = !dropdown.hidden;
    });
  }

  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      if (getApiBase()) {
        try {
          await apiRequest('/api/auth/logout', { method: 'POST' });
        } catch {
          // Always clear client session on sign out
        }
      }
      clearSession();
      window.location.reload();
    });
  }
}

// 1b. Home Page Category Counts & Interactive How It Works Steps
function initHomePage() {
  const countEls = document.querySelectorAll('[data-cat-count]');
  const stepBtns = document.querySelectorAll('[data-how-step]');
  const stepDetail = document.getElementById('how-step-detail');

  if (countEls.length > 0) {
    const updateCounts = (catalog) => {
      const counts = {};
      catalog.forEach((p) => {
        counts[p.category] = (counts[p.category] || 0) + 1;
      });
      countEls.forEach((el) => {
        const key = el.dataset.catCount;
        const n = counts[key] || 0;
        el.textContent = n > 0 ? `${n} ${n === 1 ? 'listing' : 'listings'}` : '';
      });
    };
    updateCounts(getProducts(false));
    if (getApiBase()) {
      syncProductsFromBackend().then(updateCounts);
    }
  }

  if (stepBtns.length > 0 && stepDetail) {
    stepBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.howStep || 0);
        stepBtns.forEach((b) => b.classList.toggle('how-step--active', b === btn));
        stepDetail.textContent = HOW_STEP_DETAILS[idx] || HOW_STEP_DETAILS[0];
      });
    });
  }
}

// 2. Sign In Page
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
  const defaultTitleText = cardTitle ? cardTitle.textContent : 'Sign in to rentIT';
  const defaultSubtitleText = cardSubtitle ? cardSubtitle.textContent : 'Sign in to manage your rentals';

  const params = new URLSearchParams(window.location.search);
  let isSubmitting = false;

  function showAuthMode(mode) {
    loginForm.hidden = mode !== 'login';
    if (forgotForm) forgotForm.hidden = mode !== 'forgot';
    if (signupForm) signupForm.hidden = mode !== 'signup';
    if (signupOpenBtn) signupOpenBtn.hidden = mode === 'signup';
    if (cardTitle) {
      cardTitle.textContent = mode === 'signup' ? 'Create Account' : defaultTitleText;
    }
    if (cardSubtitle) {
      cardSubtitle.textContent =
        mode === 'signup' ? 'Sign up to rent or list tech on rentIT.' : defaultSubtitleText;
    }
  }

  if (params.get('mode') === 'signup' && signupForm) {
    showAuthMode('signup');
  }

  function resolvePostLoginUrl(role) {
    if (isAdminRole(role)) {
      return './admin.html';
    }
    return './index.html';
  }

  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener('click', () => {
      const isHidden = passwordInput.type === 'password';
      passwordInput.type = isHidden ? 'text' : 'password';
      togglePasswordBtn.textContent = isHidden ? 'Hide' : 'Show';
    });
  }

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
    isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const user = res?.user || res;
      if (!user || !user.email) {
        throw new Error('Invalid authentication response from server.');
      }
      saveSession(user.name || 'User', user.email, user.role || 'user', user.wallet_balance);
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
  });

  if (forgotOpenBtn && forgotForm) {
    forgotOpenBtn.addEventListener('click', () => {
      showAuthMode('forgot');
      if (resetEmailInput && emailInput) resetEmailInput.value = emailInput.value;
    });
  }

  if (backToLoginBtn && forgotForm) {
    backToLoginBtn.addEventListener('click', () => {
      showAuthMode('login');
      if (resetStatus) resetStatus.hidden = true;
    });
  }

  if (signupOpenBtn && signupForm) {
    signupOpenBtn.addEventListener('click', () => {
      showAuthMode('signup');
      if (signupError) signupError.hidden = true;
    });
  }

  if (backToSignInBtn && signupForm) {
    backToSignInBtn.addEventListener('click', () => {
      showAuthMode('login');
      if (signupError) signupError.hidden = true;
    });
  }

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
          signupError.textContent =
            'Enter your first name, email, phone number, and a password of at least 8 characters.';
          signupError.hidden = false;
        }
        return;
      }

      if (signupError) signupError.hidden = true;
      isSubmitting = true;
      if (signupSubmitBtn) signupSubmitBtn.disabled = true;
      try {
        const res = await apiRequest('/api/register/', {
          method: 'POST',
          body: JSON.stringify({
            first_name: firstName,
            last_name: lastName,
            name,
            email,
            phone,
            address,
            password,
          }),
        });
        const user = res?.user || { name: res?.name || name, email: res?.email || email, role: 'user' };
        saveSession(user.name, user.email, user.role || 'user', user.wallet_balance);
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
    });
  }

  if (sendResetBtn && resetStatus) {
    sendResetBtn.addEventListener('click', async () => {
      const targetEmail = resetEmailInput ? resetEmailInput.value.trim() : '';
      try {
        const data = await apiRequest('/api/forgot-password/', {
          method: 'POST',
          body: JSON.stringify({ email: targetEmail }),
        });
        resetStatus.textContent =
          data?.message || `Password reset instructions sent to ${targetEmail || 'your email'}.`;
      } catch (err) {
        resetStatus.textContent = err.message || 'Enter your account email.';
      }
      resetStatus.hidden = false;
    });
  }

  if (googleOpenBtn && googleModal) {
    googleOpenBtn.addEventListener('click', () => {
      googleModal.hidden = false;
    });
  }

  if (googleCancelBtn && googleModal) {
    googleCancelBtn.addEventListener('click', () => {
      googleModal.hidden = true;
    });
  }

  if (googleDemoBtn) {
    googleDemoBtn.addEventListener('click', async () => {
      try {
        const data = await apiRequest('/api/demo-login/', { method: 'POST' });
        const user = data?.user;
        if (user && user.email) {
          saveSession(user.name || 'Demo User', user.email, user.role || 'user', user.wallet_balance);
          window.location.href = resolvePostLoginUrl(user.role);
        }
      } catch {
        if (googleModal) googleModal.hidden = true;
        if (loginError) {
          loginError.textContent = 'Demo login failed. Please try again.';
          loginError.hidden = false;
        }
      }
    });
  }
}

// 3. View All Products Page
function initProductsPage() {
  const grid = document.getElementById('product-grid');
  if (!grid) return;

  let catalog = getProducts(false);
  const params = new URLSearchParams(window.location.search);
  let activeCat = params.get('cat') || 'all';
  let priceRange = 'all';
  let sortBy = 'featured';
  let searchQuery = params.get('q') || '';

  const searchInput = document.getElementById('product-search');
  if (searchInput && searchQuery) searchInput.value = searchQuery;
  if (searchInput && params.get('focus') === 'search') {
    searchInput.focus();
  }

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
      if (q && !p.name.toLowerCase().includes(q) && !p.categoryLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (SORT_COMPARATORS[sortBy]) {
      list.sort(SORT_COMPARATORS[sortBy]);
    }

    sortButtons.forEach((btn) => {
      btn.classList.toggle('filter-option-btn--active', btn.dataset.sort === sortBy);
    });
    catButtons.forEach((btn) => {
      btn.classList.toggle('filter-cat-btn--active', btn.dataset.cat === activeCat);
    });
    priceButtons.forEach((btn) => {
      btn.classList.toggle('filter-option-btn--active', btn.dataset.price === priceRange);
    });

    const dropdownFilterCount =
      (priceRange !== 'all' ? 1 : 0) + (sortBy !== 'featured' ? 1 : 0);

    if (activeBadge) {
      activeBadge.textContent = String(dropdownFilterCount);
      activeBadge.hidden = dropdownFilterCount === 0;
    }
    if (filtersToggleBtn) {
      filtersToggleBtn.classList.toggle('filter-trigger-btn--active', dropdownFilterCount > 0);
    }
    if (resetBtn) resetBtn.hidden = dropdownFilterCount === 0 && activeCat === 'all' && !q;
    if (countEl) countEl.textContent = `${list.length} ${list.length === 1 ? 'result' : 'results'}`;

    if (list.length === 0) {
      grid.innerHTML = '<div class="surface-card"><p class="body-muted">No matching devices found.</p></div>';
      return;
    }

    grid.innerHTML = list
      .map(
        (p) => `
        <article class="product-card">
          <div class="product-card__media">
            <img src="${escapeHtml(sanitizeUrl(p.image))}" alt="${escapeHtml(p.name)}" class="product-card__img" />
          </div>
          <p class="eyebrow">${escapeHtml(p.categoryLabel)}</p>
          <h3 class="product-card__title">${escapeHtml(p.name)}</h3>
          <p class="body-muted-sm">Rent from ${escapeHtml(formatInr(p.dailyRate))} / day</p>
          <a href="./device.html?id=${encodeURIComponent(p.id)}" class="btn-outline-sm">View device</a>
        </article>
      `
      )
      .join('');
  }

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
      if (!filtersDropdown.hidden && filterPopover && !filterPopover.contains(e.target)) {
        setDropdownOpen(false);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !filtersDropdown.hidden) setDropdownOpen(false);
    });
  }

  if (filtersDoneBtn) filtersDoneBtn.addEventListener('click', () => setDropdownOpen(false));
  sortButtons.forEach((btn) =>
    btn.addEventListener('click', () => {
      sortBy = btn.dataset.sort || 'featured';
      renderProducts();
    })
  );
  catButtons.forEach((btn) =>
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.cat || 'all';
      renderProducts();
    })
  );
  priceButtons.forEach((btn) =>
    btn.addEventListener('click', () => {
      priceRange = btn.dataset.price || 'all';
      renderProducts();
    })
  );
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value;
      renderProducts();
    });
  }
  if (resetBtn) resetBtn.addEventListener('click', resetAllFilters);
  if (dropdownResetBtn) dropdownResetBtn.addEventListener('click', resetAllFilters);

  renderProducts();
  syncProductsFromBackend().then((fresh) => {
    catalog = fresh;
    renderProducts();
  });
}

// 4. Device Details Page
function initDevicePage() {
  const titleEl = document.getElementById('device-title');
  if (!titleEl) return;

  let currentProduct = null;

  const daysInput = document.getElementById('device-days-input');
  const estTotalEl = document.getElementById('device-est-total');
  const msgEl = document.getElementById('device-action-msg');
  const relatedSection = document.getElementById('related-devices-section');
  const relatedGrid = document.getElementById('related-devices-grid');

  function showMsg(text, isError = false) {
    if (!msgEl) return;
    msgEl.classList.toggle('status-banner--error', isError);
    msgEl.classList.toggle('status-banner--success', !isError);
    msgEl.textContent = text;
    msgEl.hidden = false;
  }

  function updateEstimate() {
    if (!currentProduct || !daysInput || !estTotalEl) return;
    const days = Math.max(1, Math.min(30, Math.round(Number(daysInput.value) || 1)));
    estTotalEl.textContent = `${formatInr(currentProduct.dailyRate * days)} total`;
  }

  if (daysInput) {
    daysInput.addEventListener('input', updateEstimate);
  }

  document.getElementById('add-to-cart-btn')?.addEventListener('click', () => {
    if (!currentProduct) return;
    const days = Math.max(1, Math.min(30, Math.round(Number(daysInput?.value) || 3)));
    addToCart(currentProduct, 'rent', days);
    showMsg(`Added ${currentProduct.name} (${days} day${days === 1 ? '' : 's'}) to your cart.`, false);
  });

  document.getElementById('compare-device-btn')?.addEventListener('click', () => {
    if (!currentProduct) return;
    const ids = getCompareIds();
    if (!ids.includes(currentProduct.id)) {
      ids.unshift(currentProduct.id);
      saveCompareIds(ids);
    }
    window.location.href = './compare.html';
  });

  async function submitOrder(orderType, agreedPrice, successBuilder) {
    if (!currentProduct) return;
    if (!getSession()) {
      showMsg('Please sign in first to submit a rental or purchase request.', true);
      return;
    }
    try {
      const order = await apiRequest('/api/orders/', {
        method: 'POST',
        body: JSON.stringify({
          device: currentProduct.device_id || currentProduct.id,
          order_type: orderType,
          agreed_price: agreedPrice,
        }),
      });
      showMsg(successBuilder(order), false);
    } catch (err) {
      showMsg(err.message || 'Could not create order. Please sign in and try again.', true);
    }
  }

  document.getElementById('request-rental-btn')?.addEventListener('click', () => {
    if (!currentProduct) return;
    submitOrder(
      'RENTAL',
      currentProduct.dailyRate,
      (order) =>
        `Rental request #${order.order_id} submitted for ${currentProduct.name} (${formatInr(order.agreed_price)} / day).`
    );
  });

  document.getElementById('buy-now-btn')?.addEventListener('click', () => {
    if (!currentProduct) return;
    submitOrder(
      'SALE',
      currentProduct.buyPrice,
      (order) =>
        `Purchase order #${order.order_id} submitted for ${currentProduct.name} (${formatInr(order.agreed_price)}).`
    );
  });

  document.getElementById('make-offer-btn')?.addEventListener('click', async () => {
    if (!currentProduct) return;
    if (!getSession()) {
      showMsg('Please sign in first to save this device to your wishlist.', true);
      return;
    }
    try {
      await apiRequest('/api/account/wishlist', {
        method: 'POST',
        body: JSON.stringify({ device: currentProduct.id }),
      });
      showMsg(`${currentProduct.name} saved to your wishlist.`, false);
    } catch (err) {
      showMsg(err.message || 'Could not save device.', true);
    }
  });

  function renderDevice(catalog) {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const product = catalog.find((p) => p.id === id) || catalog[0];
    currentProduct = product || null;

    if (!product) {
      document.title = 'No devices available — rentIT';
      titleEl.textContent = 'No devices available';
      document.getElementById('device-subtitle').textContent = 'Check back soon or browse the catalog.';
      return;
    }

    document.title = `${product.name} — rentIT`;
    document.getElementById('device-breadcrumb').textContent = `← ${product.categoryLabel} / DEVICE DETAILS`;
    titleEl.textContent = product.name;
    document.getElementById('device-subtitle').textContent =
      `${product.shortSpec} · Listed by ${product.owner} · ${product.location}`;
    document.getElementById('device-condition').textContent = product.condition;
    document.getElementById('device-daily').textContent = `${formatInr(product.dailyRate)} / day`;
    document.getElementById('device-buy').textContent = formatInr(product.buyPrice);
    document.getElementById('device-notes').textContent = product.notes;
    document.getElementById('device-owner').textContent = `${product.owner} · ${product.rating}`;
    document.getElementById('device-location').textContent = product.location;
    updateEstimate();

    const mainImg = document.getElementById('device-main-img');
    mainImg.src = sanitizeUrl(product.image);
    mainImg.alt = product.name;

    const specsEl = document.getElementById('device-specs');
    specsEl.innerHTML = (product.specs || [])
      .map(
        ([label, val]) =>
          `<div class="kv-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(val)}</strong></div>`
      )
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
            <img src="${escapeHtml(img)}" alt="${escapeHtml(product.name)} view ${i + 1}" />
          </button>
        `
        )
        .join('');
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

    if (relatedSection && relatedGrid) {
      const related = catalog
        .filter((p) => p.id !== product.id && p.category === product.category)
        .slice(0, 3);
      if (related.length > 0) {
        relatedSection.hidden = false;
        relatedGrid.innerHTML = related
          .map(
            (p) => `
            <article class="product-card">
              <div class="product-card__media">
                <img src="${escapeHtml(sanitizeUrl(p.image))}" alt="${escapeHtml(p.name)}" class="product-card__img" />
              </div>
              <p class="eyebrow">${escapeHtml(p.categoryLabel)}</p>
              <h3 class="product-card__title">${escapeHtml(p.name)}</h3>
              <p class="body-muted-sm">Rent from ${escapeHtml(formatInr(p.dailyRate))} / day</p>
              <a href="./device.html?id=${encodeURIComponent(p.id)}" class="btn-outline-sm">View device</a>
            </article>
          `
          )
          .join('');
      } else {
        relatedSection.hidden = true;
      }
    }
  }

  renderDevice(getProducts(false));
  syncProductsFromBackend().then(renderDevice);
}

// 5. Register Page (dedicated register.html)
function initRegisterPage() {
  const form = document.getElementById('register-form');
  if (!form) return;

  const nameInput = document.getElementById('reg-name');
  const emailInput = document.getElementById('reg-email');
  const pwInput = document.getElementById('reg-password');
  const confirmInput = document.getElementById('reg-confirm');
  const toggleBtn = document.getElementById('reg-toggle-pw');
  const errorEl = document.getElementById('register-error');
  const submitBtn = form.querySelector('button[type="submit"]');
  let isSubmitting = false;

  if (toggleBtn && pwInput) {
    toggleBtn.addEventListener('click', () => {
      const hidden = pwInput.type === 'password';
      pwInput.type = hidden ? 'text' : 'password';
      toggleBtn.textContent = hidden ? 'Hide' : 'Show';
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (errorEl) errorEl.hidden = true;

    const name = nameInput ? nameInput.value.trim() : '';
    const email = emailInput ? emailInput.value.trim() : '';
    const password = pwInput ? pwInput.value : '';
    const confirm = confirmInput ? confirmInput.value : '';

    const showErr = (msg) => {
      if (errorEl) {
        errorEl.textContent = msg;
        errorEl.hidden = false;
      }
    };

    if (!name || !email || !password) return showErr('Fill in name, email, and password.');
    if (password.length < 6) return showErr('Password must be at least 6 characters.');
    if (password !== confirm) return showErr('Passwords do not match.');

    isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      const user = res?.user || res || { name, email, role: 'user' };
      saveSession(user.name || name, user.email || email, user.role || 'user', user.wallet_balance);
      window.location.href = './index.html';
    } catch (err) {
      showErr(err.message || 'Could not create account.');
    } finally {
      isSubmitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

// 6. List / Sell a Device Page
function initListDevicePage() {
  const form = document.getElementById('list-device-form');
  if (!form) return;

  const dailyInput = document.getElementById('list-daily');
  const imgSelect = document.getElementById('list-image');
  const imgPreview = document.getElementById('list-img-preview');
  const estDaily = document.getElementById('est-daily');
  const estWeekly = document.getElementById('est-weekly');
  const errEl = document.getElementById('list-device-error');
  const successEl = document.getElementById('list-device-success');
  const submitBtn = form.querySelector('button[type="submit"]');
  let isSubmitting = false;

  if (imgSelect && imgPreview) {
    imgSelect.addEventListener('change', () => {
      imgPreview.src = sanitizeUrl(imgSelect.value, './assets/product-macbook-air.png');
    });
  }

  if (dailyInput && estDaily && estWeekly) {
    dailyInput.addEventListener('input', () => {
      const rate = Number(dailyInput.value);
      const safeRate = Number.isFinite(rate) && rate > 0 ? Math.round(rate) : 0;
      estDaily.textContent = `${formatInr(safeRate)} / day`;
      estWeekly.textContent = formatInr(safeRate * 4);
    });
  }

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

    if (!getSession()) {
      return showErr('Please sign in first to publish a device listing.');
    }

    const name = document.getElementById('list-name').value.trim();
    const category = document.getElementById('list-category').value;
    const dailyRate = Number(document.getElementById('list-daily').value);
    const buyPrice = Number(document.getElementById('list-buy').value || 0);
    const condition = document.getElementById('list-condition').value;
    const location = document.getElementById('list-location').value.trim() || 'India';
    const shortSpec = document.getElementById('list-short-spec').value.trim();
    const image = document.getElementById('list-image').value;
    const notes = document.getElementById('list-notes').value.trim();

    if (!name) return showErr('Enter a device name.');
    if (!Number.isFinite(dailyRate) || dailyRate < 100) {
      return showErr('Daily rental rate must be at least ₹100.');
    }
    if (!Number.isFinite(buyPrice) || buyPrice < 0) {
      return showErr('Buyout price must be ₹0 or greater.');
    }

    const session = getSession();
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') +
      '-' +
      Date.now().toString().slice(-4);

    const product = normalizeProduct({
      id: slug,
      name,
      category,
      dailyRate,
      buyPrice,
      condition,
      shortSpec: shortSpec || CATEGORY_LABELS[normalizeCategory(category)],
      owner: session ? session.name : 'Community Member',
      rating: '★ 5.0 (New)',
      location,
      image,
      gallery: [image],
      specs: [['Condition', condition], ['Location', location]],
      notes: notes || 'Includes charger and basic accessories.',
      published: true,
    });

    if (!product) return showErr('Please check your listing inputs.');

    isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;
    try {
      const created = await apiRequest('/api/products', {
        method: 'POST',
        body: JSON.stringify(product),
      });
      const savedProduct = normalizeProduct(created || product) || product;
      const catalog = getProducts(true);
      catalog.unshift(savedProduct);
      safeStorageSet(PRODUCTS_KEY, catalog);

      if (successEl) {
        successEl.innerHTML = `"${escapeHtml(savedProduct.name)}" is live. <a href="./device.html?id=${encodeURIComponent(savedProduct.id)}" style="text-decoration: underline">View listing</a>`;
        successEl.hidden = false;
      }
      form.reset();
    } catch (err) {
      showErr(err.message || 'Could not publish device.');
    } finally {
      isSubmitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

// 7. Account Workspace Page (Rentals, Orders, Listings, Wishlist, Wallet, Notifications from SQL)
async function initAccountPage() {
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
  const validTabs = new Set(['rentals', 'orders', 'listings', 'wishlist', 'wallet', 'notifications']);
  let activeTab = validTabs.has(params.get('tab')) ? params.get('tab') : 'rentals';

  const TAB_TITLES = {
    rentals: 'My rentals',
    orders: 'My orders',
    listings: 'My listings',
    wishlist: 'Wishlist',
    wallet: 'Wallet',
    notifications: 'Notifications',
  };

  const tabBtns = document.querySelectorAll('[data-account-tab]');
  const panelTitle = document.getElementById('account-panel-title');
  const panelBody = document.getElementById('account-panel-body');

  let activity = {
    wallet_balance: session.wallet_balance || 0,
    rentals: [],
    orders: [],
    listings: [],
    wishlist: [],
    notifications: [],
  };

  function renderTab() {
    tabBtns.forEach((b) => {
      b.classList.toggle('account-tab-btn--active', b.dataset.accountTab === activeTab);
    });
    if (panelTitle) panelTitle.textContent = TAB_TITLES[activeTab] || 'My account';
    if (!panelBody) return;

    if (activeTab === 'wallet') {
      panelBody.innerHTML = `
        <div class="account-item-row">
          <div>
            <div class="account-item-row__title">Available RentIT Credits</div>
            <div class="account-item-row__meta">Signed in as ${escapeHtml(session.email)}</div>
          </div>
          <strong>${escapeHtml(formatInr(activity.wallet_balance))}</strong>
        </div>
      `;
      return;
    }

    const items = activity[activeTab] || [];
    if (items.length === 0) {
      panelBody.innerHTML = `
        <p class="body-muted">No items in ${escapeHtml(TAB_TITLES[activeTab].toLowerCase())} yet.</p>
        <div><a href="./products.html" class="btn-outline-sm">Browse devices</a></div>
      `;
      return;
    }

    panelBody.innerHTML = items
      .map(
        (item) => `
        <div class="account-item-row">
          <div>
            <div class="account-item-row__title">${escapeHtml(item.name)}</div>
            <div class="account-item-row__meta">${escapeHtml(item.status)} · ${escapeHtml(item.date)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:10px">
            <strong>${escapeHtml(item.price)}</strong>
            ${item.id ? `<a href="./device.html?id=${encodeURIComponent(item.id)}" class="btn-outline-sm">View</a>` : ''}
          </div>
        </div>
      `
      )
      .join('');
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.accountTab || 'rentals';
      renderTab();
    });
  });

  renderTab();
  try {
    const fresh = await apiRequest('/api/account/activity', { method: 'GET' });
    if (fresh && typeof fresh === 'object') {
      activity = { ...activity, ...fresh };
      saveSession(session.name, session.email, session.role, activity.wallet_balance);
      renderTab();
    }
  } catch (err) {
    if (err && err.status === 401) {
      clearSession();
      signedInWrap.hidden = true;
      guestCard.hidden = false;
    }
  }
}

// 8. Help & Support Page
function initHelpPage() {
  const faqSearch = document.getElementById('faq-search');
  if (faqSearch) {
    const items = document.querySelectorAll('#faq-list .faq-item');
    faqSearch.addEventListener('input', () => {
      const q = faqSearch.value.trim().toLowerCase();
      items.forEach((item) => {
        item.hidden = Boolean(q) && !item.textContent.toLowerCase().includes(q);
      });
    });
  }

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

    try {
      const res = await apiRequest('/api/support', {
        method: 'POST',
        body: JSON.stringify({ name, email, topic, message }),
      });
      if (statusEl) {
        statusEl.textContent = res?.message || `Message received under "${topic}". We will reply to ${email}.`;
        statusEl.hidden = false;
      }
      form.reset();
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Could not send message.';
        errEl.hidden = false;
      }
    }
  });
}

// 9. Offers & Bundles Page
function initOffersPage() {
  const grid = document.getElementById('bundles-grid');
  if (!grid) return;

  const slider = document.getElementById('bundle-days-slider');
  const daysLabel = document.getElementById('bundle-days-label');
  let catalog = getProducts(false);

  document.querySelectorAll('[data-copy-code]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const code = chip.dataset.copyCode || '';
      if (navigator.clipboard && code) {
        navigator.clipboard.writeText(code).catch(() => {});
      }
      const orig = chip.textContent;
      chip.textContent = `Copied ${code}`;
      setTimeout(() => {
        chip.textContent = orig;
      }, 1400);
    });
  });

  function renderBundles() {
    const days = Math.max(1, Math.min(7, Number(slider?.value || 3)));
    if (daysLabel) daysLabel.textContent = `${days} ${days === 1 ? 'day' : 'days'}`;

    grid.innerHTML = CURATED_BUNDLES.map((bundle) => {
      const items = bundle.itemIds
        .map((id) => catalog.find((p) => p.id === id))
        .filter(Boolean);
      const rawTotal = items.reduce((sum, p) => sum + p.dailyRate * days, 0);
      const finalTotal = Math.round(rawTotal * (1 - bundle.discount));
      const pct = Math.round(bundle.discount * 100);
      const names = items.map((p) => escapeHtml(p.name)).join(' + ');
      return `
        <article class="offer-card">
          <span class="pill-badge">Save ${pct}%</span>
          <h3 class="card-heading">${escapeHtml(bundle.title)}</h3>
          <p class="body-muted-sm">${escapeHtml(bundle.subtitle)}</p>
          <p class="body-muted-sm"><strong>Includes:</strong> ${names || 'Bundle items'}</p>
          <div class="kv-row">
            <span>${days}-day bundle total</span>
            <strong>${escapeHtml(formatInr(finalTotal))}</strong>
          </div>
          <button type="button" class="btn-neon-full" data-add-bundle="${escapeHtml(bundle.id)}">
            Add bundle to cart
          </button>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-add-bundle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bundle = CURATED_BUNDLES.find((b) => b.id === btn.dataset.addBundle);
        if (!bundle) return;
        const days = Math.max(1, Math.min(7, Number(slider?.value || 3)));
        bundle.itemIds.forEach((id) => {
          const prod = catalog.find((p) => p.id === id);
          if (prod) addToCart(prod, 'rent', days);
        });
        btn.textContent = 'Added to cart';
        setTimeout(() => {
          btn.textContent = 'Add bundle to cart';
        }, 1400);
      });
    });
  }

  if (slider) slider.addEventListener('input', renderBundles);
  renderBundles();
  syncProductsFromBackend().then((fresh) => {
    catalog = fresh;
    renderBundles();
  });
}

// 10. Compare Devices Page
function initComparePage() {
  const thead = document.getElementById('compare-thead');
  const tbody = document.getElementById('compare-tbody');
  if (!thead || !tbody) return;

  const slots = [0, 1, 2].map((i) => document.getElementById(`cmp-slot-${i}`));
  const resetBtn = document.getElementById('compare-reset-btn');
  let catalog = getProducts(false);

  function renderSelects() {
    let ids = getCompareIds().filter((id) => catalog.some((p) => p.id === id));
    if (ids.length === 0 && catalog.length >= 2) {
      ids = [catalog[0].id, catalog[1].id];
      saveCompareIds(ids);
    }

    slots.forEach((sel, idx) => {
      if (!sel) return;
      const options = [`<option value="">None</option>`]
        .concat(
          catalog.map(
            (p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(formatInr(p.dailyRate))}/day)</option>`
          )
        )
        .join('');
      sel.innerHTML = options;
      sel.value = ids[idx] || '';
    });

    renderTable();
  }

  function renderTable() {
    const selected = slots
      .map((s) => catalog.find((p) => p.id === s?.value))
      .filter(Boolean);

    if (selected.length === 0) {
      thead.innerHTML = '';
      tbody.innerHTML = '<tr><td class="body-muted">Select at least one device above to compare.</td></tr>';
      return;
    }

    thead.innerHTML = `
      <tr>
        <th>Feature</th>
        ${selected
          .map(
            (p) => `
            <th>
              <img src="${escapeHtml(sanitizeUrl(p.image))}" alt="${escapeHtml(p.name)}" class="compare-thumb" />
              <div>${escapeHtml(p.name)}</div>
            </th>
          `
          )
          .join('')}
      </tr>
    `;

    const rows = [
      ['Category', (p) => p.categoryLabel],
      ['Daily rate', (p) => `${formatInr(p.dailyRate)} / day`],
      ['Buyout price', (p) => formatInr(p.buyPrice)],
      ['Condition', (p) => p.condition],
      ['Highlights', (p) => p.shortSpec],
      ['Owner', (p) => `${p.owner} · ${p.rating}`],
      ['Location', (p) => p.location],
    ];

    tbody.innerHTML = rows
      .map(
        ([label, fn]) => `
        <tr>
          <td><strong>${escapeHtml(label)}</strong></td>
          ${selected.map((p) => `<td>${escapeHtml(fn(p))}</td>`).join('')}
        </tr>
      `
      )
      .join('');
  }

  slots.forEach((sel) => {
    if (!sel) return;
    sel.addEventListener('change', () => {
      saveCompareIds(slots.map((s) => s?.value || ''));
      renderTable();
    });
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      saveCompareIds([]);
      renderSelects();
    });
  }

  renderSelects();
  syncProductsFromBackend().then((fresh) => {
    catalog = fresh;
    renderSelects();
  });
}

// 11. Rental Cart & Checkout Page
function initCartPage() {
  const listEl = document.getElementById('cart-items-list');
  if (!listEl) return;

  const emptyEl = document.getElementById('cart-empty');
  const clearBtn = document.getElementById('clear-cart-btn');
  const startDateInput = document.getElementById('cart-start-date');
  const returnNoteEl = document.getElementById('cart-return-note');
  const handoffSelect = document.getElementById('cart-handoff');
  const promoForm = document.getElementById('cart-promo-form');
  const promoInput = document.getElementById('cart-promo-input');
  const promoMsg = document.getElementById('cart-promo-msg');
  const walletWrap = document.getElementById('cart-wallet-wrap');
  const walletCheckbox = document.getElementById('cart-use-wallet');
  const walletLabel = document.getElementById('cart-wallet-label');
  const walletRow = document.getElementById('cart-wallet-row');
  const walletDiscountEl = document.getElementById('cart-wallet-discount');
  const subtotalEl = document.getElementById('cart-subtotal');
  const deliveryEl = document.getElementById('cart-delivery');
  const discountEl = document.getElementById('cart-discount');
  const depositEl = document.getElementById('cart-deposit');
  const totalEl = document.getElementById('cart-total');
  const checkoutBtn = document.getElementById('checkout-btn');
  const statusEl = document.getElementById('checkout-status');
  const errEl = document.getElementById('checkout-error');

  let appliedPromo = '';

  if (startDateInput && !startDateInput.value) {
    startDateInput.value = new Date().toISOString().slice(0, 10);
  }

  function renderCart() {
    const items = getCart();
    const session = getSession();
    const walletBalance = session ? Number(session.wallet_balance || 0) : 0;

    if (walletWrap && walletLabel) {
      walletWrap.hidden = !session || walletBalance <= 0;
      walletLabel.textContent = `Apply RentIT Wallet credits (${formatInr(walletBalance)} available)`;
    }

    if (items.length === 0) {
      listEl.innerHTML = '';
      if (emptyEl) emptyEl.hidden = false;
      if (clearBtn) clearBtn.hidden = true;
      if (checkoutBtn) checkoutBtn.disabled = true;
      if (subtotalEl) subtotalEl.textContent = '₹0';
      if (deliveryEl) deliveryEl.textContent = '₹0';
      if (discountEl) discountEl.textContent = '-₹0';
      if (depositEl) depositEl.textContent = '₹0';
      if (walletRow) walletRow.hidden = true;
      if (totalEl) totalEl.textContent = '₹0';
      if (returnNoteEl) returnNoteEl.textContent = '';
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (clearBtn) clearBtn.hidden = false;
    if (checkoutBtn) checkoutBtn.disabled = false;

    let subtotal = 0;
    let deposit = 0;
    let maxDays = 0;

    listEl.innerHTML = items
      .map((item, idx) => {
        const isBuy = item.mode === 'buy';
        const line = isBuy ? Number(item.buyPrice || 0) : Number(item.dailyRate || 0) * Number(item.days || 1);
        subtotal += line;
        if (!isBuy) {
          deposit += 1000;
          maxDays = Math.max(maxDays, Number(item.days || 1));
        }
        return `
          <div class="account-item-row" style="flex-wrap: wrap; gap: 12px">
            <div style="display:flex;align-items:center;gap:12px">
              <img src="${escapeHtml(sanitizeUrl(item.image))}" alt="${escapeHtml(item.name)}" style="width:60px;height:46px;object-fit:cover;border-radius:8px;border:1px solid var(--border-nav)" />
              <div>
                <div class="account-item-row__title">${escapeHtml(item.name)}</div>
                <div class="account-item-row__meta">${escapeHtml(isBuy ? 'Purchase' : `${formatInr(item.dailyRate)} / day`)}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <select class="form-input" style="width:auto;padding:6px 10px" data-cart-mode="${idx}">
                <option value="rent" ${isBuy ? '' : 'selected'}>Rent</option>
                <option value="buy" ${isBuy ? 'selected' : ''}>Buy</option>
              </select>
              ${isBuy ? '' : `<input type="number" min="1" max="30" value="${escapeHtml(item.days)}" class="cart-mini-input" data-cart-days="${idx}" aria-label="Rental days" />`}
              <strong>${escapeHtml(formatInr(line))}</strong>
              <button type="button" class="btn-outline-sm" data-cart-remove="${idx}">Remove</button>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-cart-mode]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const next = getCart();
        const i = Number(sel.dataset.cartMode);
        if (next[i]) next[i].mode = sel.value === 'buy' ? 'buy' : 'rent';
        saveCart(next);
        renderCart();
      });
    });

    listEl.querySelectorAll('[data-cart-days]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const next = getCart();
        const i = Number(inp.dataset.cartDays);
        if (next[i]) next[i].days = Math.max(1, Math.min(30, Math.round(Number(inp.value) || 1)));
        saveCart(next);
        renderCart();
      });
    });

    listEl.querySelectorAll('[data-cart-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = getCart();
        next.splice(Number(btn.dataset.cartRemove), 1);
        saveCart(next);
        renderCart();
      });
    });

    if (returnNoteEl && startDateInput?.value && maxDays > 0) {
      const start = new Date(`${startDateInput.value}T00:00:00`);
      start.setDate(start.getDate() + maxDays);
      returnNoteEl.textContent = `Estimated return by ${start.toLocaleDateString('en-IN')}`;
    } else if (returnNoteEl) {
      returnNoteEl.textContent = '';
    }

    const delivery = handoffSelect?.value === 'delivery' ? 150 : 0;
    const rate = PROMO_RATES[appliedPromo] || 0;
    const discount = Math.round(subtotal * rate);
    const beforeWallet = Math.max(0, subtotal + delivery - discount);
    const walletApplied = walletCheckbox?.checked && walletBalance > 0 ? Math.min(walletBalance, beforeWallet) : 0;
    const total = Math.max(0, beforeWallet - walletApplied + deposit);

    if (subtotalEl) subtotalEl.textContent = formatInr(subtotal);
    if (deliveryEl) deliveryEl.textContent = formatInr(delivery);
    if (discountEl) discountEl.textContent = `-${formatInr(discount)}`;
    if (depositEl) depositEl.textContent = formatInr(deposit);
    if (walletRow && walletDiscountEl) {
      walletRow.hidden = walletApplied <= 0;
      walletDiscountEl.textContent = `-${formatInr(walletApplied)}`;
    }
    if (totalEl) totalEl.textContent = formatInr(total);
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      saveCart([]);
      renderCart();
    });
  }
  if (startDateInput) startDateInput.addEventListener('change', renderCart);
  if (handoffSelect) handoffSelect.addEventListener('change', renderCart);
  if (walletCheckbox) walletCheckbox.addEventListener('change', renderCart);

  if (promoForm) {
    promoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = (promoInput?.value || '').trim().toUpperCase();
      if (PROMO_RATES[code]) {
        appliedPromo = code;
        if (promoMsg) {
          promoMsg.textContent = `Applied ${code} (${Math.round(PROMO_RATES[code] * 100)}% off subtotal).`;
          promoMsg.hidden = false;
        }
      } else {
        appliedPromo = '';
        if (promoMsg) {
          promoMsg.textContent = 'Invalid code. Try RENT10 or WEEKEND15.';
          promoMsg.hidden = false;
        }
      }
      renderCart();
    });
  }

  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', async () => {
      if (statusEl) statusEl.hidden = true;
      if (errEl) errEl.hidden = true;

      if (!getSession()) {
        if (errEl) {
          errEl.textContent = 'Please sign in before confirming your booking.';
          errEl.hidden = false;
        }
        return;
      }

      const items = getCart();
      if (items.length === 0) return;

      checkoutBtn.disabled = true;
      try {
        const res = await apiRequest('/api/checkout', {
          method: 'POST',
          body: JSON.stringify({
            items: items.map((i) => ({ id: i.id, mode: i.mode, days: i.days })),
            startDate: startDateInput?.value || '',
            handoff: handoffSelect?.value || 'pickup',
            promoCode: appliedPromo,
            useWallet: Boolean(walletCheckbox?.checked),
          }),
        });
        const session = getSession();
        if (session && typeof res.wallet_balance === 'number') {
          saveSession(session.name, session.email, session.role, res.wallet_balance);
        }
        saveCart([]);
        appliedPromo = '';
        renderCart();
        if (statusEl) {
          statusEl.textContent = res?.message || 'Booking confirmed!';
          statusEl.hidden = false;
        }
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message || 'Checkout failed. Please try again.';
          errEl.hidden = false;
        }
      } finally {
        checkoutBtn.disabled = getCart().length === 0;
      }
    });
  }

  renderCart();
}

window.RentitStore = Object.freeze({
  PRODUCTS_KEY,
  SITE_CONFIG_KEY,
  CATEGORY_LABELS,
  DEFAULT_PRODUCTS,
  DEFAULT_SITE_CONFIG,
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
});

document.addEventListener('DOMContentLoaded', () => {
  applySiteConfig(getSiteConfig());
  if (getApiBase()) {
    syncSiteConfigFromBackend().then(applySiteConfig);
  }
  initHeaderSession();
  initHomePage();
  initLoginPage();
  initRegisterPage();
  initProductsPage();
  initDevicePage();
  initListDevicePage();
  initAccountPage();
  initHelpPage();
  initOffersPage();
  initComparePage();
  initCartPage();
});
