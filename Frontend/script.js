// Simple demo session + product data for RentIT (HTML/CSS/JS)
const SESSION_KEY = 'rentit_demo_user';

const PRODUCTS = [
  {
    id: 'epson-home-cinema-1080',
    name: 'Epson Home Cinema 1080',
    category: 'projectors',
    categoryLabel: 'PROJECTORS',
    dailyRate: 2380,
    buyPrice: 36465,
    condition: 'Very good condition',
    shortSpec: 'Full HD projector',
    owner: 'Maya Chen',
    rating: '★ 4.9 (24)',
    location: 'Brooklyn, NY',
    image: './assets/product-epson-1080.png',
    gallery: [
      './assets/product-epson-1080.png',
      './assets/product-epson-rear.png',
      './assets/product-epson-accessories.png',
    ],
    specs: [
      ['Resolution / brightness', '1920 × 1080 / 3,400 lm'],
      ['Inputs', '2 × HDMI'],
    ],
    notes: 'Light wear on the case. Remote and power cable included.',
  },
  {
    id: 'benq-th575',
    name: 'BenQ TH575',
    category: 'projectors',
    categoryLabel: 'PROJECTORS',
    dailyRate: 2720,
    buyPrice: 40715,
    condition: 'Like new condition',
    shortSpec: 'Full HD · 3,800 lm',
    owner: 'Jordan Lee',
    rating: '★ 4.8 (18)',
    location: 'Queens, NY',
    image: './assets/product-benq-th575.png',
    specs: [
      ['Resolution / brightness', '1920 × 1080 / 3,800 lm'],
      ['Inputs', '2 × HDMI, USB-A'],
    ],
    notes: 'Includes original remote, HDMI cable, and padded carry sleeve.',
  },
  {
    id: 'anker-nebula-capsule-3',
    name: 'Anker Nebula Capsule 3',
    category: 'projectors',
    categoryLabel: 'PROJECTORS',
    dailyRate: 1870,
    buyPrice: 29665,
    condition: 'Good condition',
    shortSpec: 'Portable Full HD',
    owner: 'Nina Patel',
    rating: '★ 4.9 (31)',
    location: 'Manhattan, NY',
    image: './assets/product-nebula-capsule.png',
    specs: [
      ['Resolution / brightness', '1920 × 1080 / 200 ANSI lm'],
      ['Battery', 'Up to 2.5 hrs playback'],
    ],
    notes: 'Compact portable projector with USB-C charger and mini tripod.',
  },
  {
    id: 'macbook-air-m3',
    name: 'MacBook Air 13″ (M3)',
    category: 'laptops',
    categoryLabel: 'LAPTOPS',
    dailyRate: 2975,
    buyPrice: 80665,
    condition: 'Like new condition',
    shortSpec: '13.6″ Display · Everyday work',
    owner: 'Alex Rivera',
    rating: '★ 5.0 (14)',
    location: 'Brooklyn, NY',
    image: './assets/product-macbook-air.png',
    specs: [
      ['Display', '13.6″ Liquid Retina'],
      ['Best for', 'Everyday work'],
    ],
    notes: 'Lightweight Mac for everyday work and travel. MagSafe charger included.',
  },
  {
    id: 'thinkpad-x1-carbon-gen12',
    name: 'ThinkPad X1 Carbon Gen 12',
    category: 'laptops',
    categoryLabel: 'LAPTOPS',
    dailyRate: 2465,
    buyPrice: 76415,
    condition: 'Very good condition',
    shortSpec: '14″ Display · Business',
    owner: 'Taylor Kim',
    rating: '★ 4.7 (11)',
    location: 'Jersey City, NJ',
    image: './assets/product-thinkpad-x1.png',
    specs: [
      ['Display', '14″ Anti-glare'],
      ['Best for', 'Business'],
    ],
    notes: 'Business laptop with a compact 14-inch design and USB-C charger.',
  },
  {
    id: 'rog-zephyrus-g14',
    name: 'ROG Zephyrus G14 (2024)',
    category: 'laptops',
    categoryLabel: 'LAPTOPS',
    dailyRate: 3570,
    buyPrice: 106165,
    condition: 'Like new condition',
    shortSpec: '14″ OLED · Gaming',
    owner: 'Samir Rao',
    rating: '★ 4.9 (22)',
    location: 'Manhattan, NY',
    image: './assets/product-rog-g14.png',
    specs: [
      ['Display', '14″ 120 Hz OLED'],
      ['Best for', 'Gaming'],
    ],
    notes: 'Compact gaming laptop with dedicated graphics and power brick.',
  },
  {
    id: 'sony-a7-iv',
    name: 'Sony a7 IV',
    category: 'cameras',
    categoryLabel: 'CAMERAS',
    dailyRate: 3825,
    buyPrice: 161415,
    condition: 'Very good condition',
    shortSpec: 'Full frame · 33 MP',
    owner: 'Maya Chen',
    rating: '★ 4.9 (24)',
    location: 'Brooklyn, NY',
    image: './assets/product-sony-a7iv.png',
    specs: [
      ['Sensor', 'Full frame'],
      ['Resolution', '33 MP'],
    ],
    notes: 'Hybrid full-frame body for photos and video with 2 batteries.',
  },
  {
    id: 'canon-eos-r6-mark-ii',
    name: 'Canon EOS R6 Mark II',
    category: 'cameras',
    categoryLabel: 'CAMERAS',
    dailyRate: 4080,
    buyPrice: 165665,
    condition: 'Like new condition',
    shortSpec: 'Full frame · 24.2 MP',
    owner: 'Elena Brooks',
    rating: '★ 4.9 (19)',
    location: 'Astoria, NY',
    image: './assets/product-canon-r6.png',
    specs: [
      ['Sensor', 'Full frame'],
      ['Resolution', '24.2 MP'],
    ],
    notes: 'Full-frame body for fast-moving subjects with RF kit lens.',
  },
  {
    id: 'fujifilm-xt5',
    name: 'Fujifilm X-T5',
    category: 'cameras',
    categoryLabel: 'CAMERAS',
    dailyRate: 2380,
    buyPrice: 118915,
    condition: 'Very good condition',
    shortSpec: 'APS-C · 40.2 MP',
    owner: 'Nina Patel',
    rating: '★ 4.9 (31)',
    location: 'Hoboken, NJ',
    image: './assets/product-fujifilm-xt5.png',
    specs: [
      ['Sensor', 'APS-C'],
      ['Resolution', '40.2 MP'],
    ],
    notes: 'Compact body focused on still photography with XF lens.',
  },
  {
    id: 'playstation-5',
    name: 'PlayStation 5',
    category: 'gaming-consoles',
    categoryLabel: 'GAMING CONSOLES',
    dailyRate: 2040,
    buyPrice: 35615,
    condition: 'Very good condition',
    shortSpec: 'TV · 825 GB',
    owner: 'Marcus Vance',
    rating: '★ 4.8 (27)',
    location: 'Brooklyn, NY',
    image: './assets/product-ps5.png',
    specs: [
      ['Play style', 'TV'],
      ['Storage', '825 GB'],
    ],
    notes: 'Disc console with DualSense controller and HDMI 2.1 cable.',
  },
  {
    id: 'xbox-series-x',
    name: 'Xbox Series X',
    category: 'gaming-consoles',
    categoryLabel: 'GAMING CONSOLES',
    dailyRate: 1870,
    buyPrice: 33915,
    condition: 'Good condition',
    shortSpec: 'TV · 1 TB',
    owner: 'Jordan Lee',
    rating: '★ 4.8 (18)',
    location: 'Manhattan, NY',
    image: './assets/product-xbox-x.png',
    specs: [
      ['Play style', 'TV'],
      ['Storage', '1 TB'],
    ],
    notes: 'Black 1 TB model with a disc drive and wireless controller.',
  },
  {
    id: 'nintendo-switch-oled',
    name: 'Nintendo Switch OLED',
    category: 'gaming-consoles',
    categoryLabel: 'GAMING CONSOLES',
    dailyRate: 1530,
    buyPrice: 23715,
    condition: 'Like new condition',
    shortSpec: 'Hybrid · 64 GB',
    owner: 'Maya Chen',
    rating: '★ 4.9 (24)',
    location: 'Brooklyn, NY',
    image: './assets/product-switch-oled.png',
    specs: [
      ['Play style', 'Hybrid'],
      ['Storage', '64 GB'],
    ],
    notes: 'Play handheld, on a tabletop, or on a TV. Dock and case included.',
  },
];

function formatInr(amount) {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(name, email) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ name, email }));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

// 1. Shared Header & Auth State
function initHeaderSession() {
  const session = getSession();
  const profileBtn = document.getElementById('profile-menu-btn');
  const dropdown = document.getElementById('profile-dropdown');
  const profileName = document.getElementById('profile-name');
  const profileEmail = document.getElementById('profile-email');
  const signOutBtn = document.getElementById('sign-out-btn');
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
    signOutBtn.addEventListener('click', () => {
      clearSession();
      window.location.reload();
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

  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener('click', () => {
      const isHidden = passwordInput.type === 'password';
      passwordInput.type = isHidden ? 'text' : 'password';
      togglePasswordBtn.textContent = isHidden ? 'Hide' : 'Show';
    });
  }

  loginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const email = emailInput ? emailInput.value.trim() : '';
    const password = passwordInput ? passwordInput.value.trim() : '';

    if (!email || !password) {
      if (loginError) {
        loginError.textContent = 'Enter your email address and password to continue.';
        loginError.hidden = false;
      }
      return;
    }

    const rawName = email.split('@')[0].replace(/[._-]/g, ' ');
    const displayName = rawName.replace(/\b\w/g, (c) => c.toUpperCase()) || 'User';
    saveSession(displayName, email);
    window.location.href = './index.html';
  });

  if (forgotOpenBtn && forgotForm) {
    forgotOpenBtn.addEventListener('click', () => {
      loginForm.hidden = true;
      forgotForm.hidden = false;
      if (resetEmailInput && emailInput) resetEmailInput.value = emailInput.value;
    });
  }

  if (backToLoginBtn && forgotForm) {
    backToLoginBtn.addEventListener('click', () => {
      forgotForm.hidden = true;
      loginForm.hidden = false;
      if (resetStatus) resetStatus.hidden = true;
    });
  }

  if (sendResetBtn && resetStatus) {
    sendResetBtn.addEventListener('click', () => {
      const targetEmail = resetEmailInput ? resetEmailInput.value.trim() : '';
      resetStatus.textContent = `Password reset instructions sent to ${targetEmail || 'your email'}.`;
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
    googleDemoBtn.addEventListener('click', () => {
      saveSession('Demo User', 'demo.user@rentit.in');
      window.location.href = './index.html';
    });
  }
}

// 3. View All Products Page
function initProductsPage() {
  const grid = document.getElementById('product-grid');
  if (!grid) return;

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
    const list = PRODUCTS.filter((p) => {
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
            <img src="${p.image}" alt="${p.name}" class="product-card__img" />
          </div>
          <p class="eyebrow">${p.categoryLabel}</p>
          <h3 class="product-card__title">${p.name}</h3>
          <p class="body-muted-sm">Rent from ${formatInr(p.dailyRate)} / day</p>
          <a href="./device.html?id=${p.id}" class="btn-outline-sm">View device</a>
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

  if (filtersDoneBtn) {
    filtersDoneBtn.addEventListener('click', () => setDropdownOpen(false));
  }

  sortButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      sortBy = btn.dataset.sort || 'featured';
      renderProducts();
    });
  });

  catButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.cat || 'all';
      renderProducts();
    });
  });

  priceButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      priceRange = btn.dataset.price || 'all';
      renderProducts();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value;
      renderProducts();
    });
  }

  if (resetBtn) resetBtn.addEventListener('click', resetAllFilters);
  if (dropdownResetBtn) dropdownResetBtn.addEventListener('click', resetAllFilters);

  renderProducts();
}

// 4. Device Details Page
function initDevicePage() {
  const titleEl = document.getElementById('device-title');
  if (!titleEl) return;

  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const product = PRODUCTS.find((p) => p.id === id) || PRODUCTS[0];

  document.title = `${product.name} — rentIT`;
  document.getElementById('device-breadcrumb').textContent = `← ${product.categoryLabel} / DEVICE DETAILS`;
  titleEl.textContent = product.name;
  document.getElementById('device-subtitle').textContent = `${product.shortSpec} · Listed by ${product.owner} · ${product.location}`;
  document.getElementById('device-condition').textContent = product.condition;
  document.getElementById('device-daily').textContent = `${formatInr(product.dailyRate)} / day`;
  document.getElementById('device-buy').textContent = formatInr(product.buyPrice);
  document.getElementById('device-notes').textContent = product.notes;
  document.getElementById('device-owner').textContent = `${product.owner} · ${product.rating}`;
  document.getElementById('device-location').textContent = product.location;

  const mainImg = document.getElementById('device-main-img');
  mainImg.src = product.image;
  mainImg.alt = product.name;

  const specsEl = document.getElementById('device-specs');
  specsEl.innerHTML = product.specs
    .map(([label, val]) => `<div class="kv-row"><span>${label}</span><strong>${val}</strong></div>`)
    .join('');

  const thumbsEl = document.getElementById('device-thumbs');
  const gallery = product.gallery || [product.image];
  if (gallery.length > 1) {
    thumbsEl.innerHTML = gallery
      .map(
        (img, i) => `
        <button type="button" class="gallery-thumb${i === 0 ? ' gallery-thumb--active' : ''}" data-src="${img}">
          <img src="${img}" alt="${product.name} view ${i + 1}" />
        </button>
      `
      )
      .join('');
    thumbsEl.querySelectorAll('.gallery-thumb').forEach((btn) => {
      btn.addEventListener('click', () => {
        mainImg.src = btn.dataset.src;
        thumbsEl.querySelectorAll('.gallery-thumb').forEach((b) => b.classList.remove('gallery-thumb--active'));
        btn.classList.add('gallery-thumb--active');
      });
    });
  } else {
    thumbsEl.hidden = true;
  }

  const msgEl = document.getElementById('device-action-msg');
  function showMsg(text) {
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.hidden = false;
  }

  document.getElementById('request-rental-btn')?.addEventListener('click', () => {
    showMsg(`Rental request prepared for ${product.name} (${formatInr(product.dailyRate)} / day).`);
  });
  document.getElementById('buy-now-btn')?.addEventListener('click', () => {
    showMsg(`Purchase selected for ${product.name} (${formatInr(product.buyPrice)}).`);
  });
  document.getElementById('make-offer-btn')?.addEventListener('click', () => {
    showMsg(`Offer prompt opened for ${product.owner} on ${product.name}.`);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initHeaderSession();
  initLoginPage();
  initProductsPage();
  initDevicePage();
});
