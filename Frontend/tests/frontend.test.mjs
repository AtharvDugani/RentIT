import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const frontendDir = path.resolve(process.cwd(), 'Frontend');

function createStorageMock() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

function loadRentitStore(overrides = {}) {
  const localStorage = createStorageMock();
  const window = {
    location: { search: '', href: '' },
  };
  const document = {
    cookie: overrides.cookie || '',
    addEventListener() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    getElementById() {
      return null;
    },
  };
  const context = {
    window,
    document,
    localStorage,
    fetch: overrides.fetch,
    URL,
    URLSearchParams,
    console,
    setTimeout,
    clearTimeout,
  };
  window.window = window;

  let code = fs.readFileSync(path.join(frontendDir, 'script.js'), 'utf8');
  if (overrides.apiBase) {
    code = code.replace("apiBase: '',", `apiBase: '${overrides.apiBase}',`);
  }
  vm.runInNewContext(code, context, { filename: 'Frontend/script.js' });
  return { Store: window.RentitStore, localStorage };
}

test('escapeHtml neutralizes HTML and attribute injection characters', () => {
  const { Store } = loadRentitStore();
  assert.equal(
    Store.escapeHtml('<script>alert("xss")</script>`\'&'),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;&#96;&#39;&amp;'
  );
});

test('sanitizeUrl allows safe relative and http(s) URLs while rejecting dangerous protocols', () => {
  const { Store } = loadRentitStore();
  assert.equal(Store.sanitizeUrl('./assets/hero-gear.png'), './assets/hero-gear.png');
  assert.equal(
    Store.sanitizeUrl('https://cdn.example.com/item.png'),
    'https://cdn.example.com/item.png'
  );
  assert.equal(Store.sanitizeUrl('javascript:alert(1)', './fallback.png'), './fallback.png');
  assert.equal(Store.sanitizeUrl('data:text/html,<script>', './fallback.png'), './fallback.png');
  assert.equal(Store.sanitizeUrl('//evil.example.com/a.png', './fallback.png'), './fallback.png');
});

test('formatInr formats valid amounts in INR and clamps negative/NaN values', () => {
  const { Store } = loadRentitStore();
  assert.equal(Store.formatInr(2380), '₹2,380');
  assert.equal(Store.formatInr(106165), '₹1,06,165');
  assert.equal(Store.formatInr(-50), '₹0');
  assert.equal(Store.formatInr('not-a-number'), '₹0');
});

test('isAdminRole grants access strictly to admin and superadmin', () => {
  const { Store } = loadRentitStore();
  assert.equal(Store.isAdminRole('admin'), true);
  assert.equal(Store.isAdminRole('superadmin'), true);
  assert.equal(Store.isAdminRole('user'), false);
  assert.equal(Store.isAdminRole('guest'), false);
  assert.equal(Store.isAdminRole(''), false);
  assert.equal(Store.isAdminRole(null), false);
});

test('normalizeProduct validates pricing, categories, and image safety', () => {
  const { Store } = loadRentitStore();
  const valid = Store.normalizeProduct({
    id: ' Sony FX3 !! ',
    name: '  Sony FX3  ',
    category: 'cameras',
    dailyRate: 4500,
    buyPrice: 210000,
    image: 'javascript:alert(1)',
    specs: [['Sensor', 'Full frame']],
  });

  assert.ok(valid);
  assert.equal(valid.id, 'sony-fx3');
  assert.equal(valid.name, 'Sony FX3');
  assert.equal(valid.categoryLabel, 'CAMERAS');
  assert.equal(valid.image, './assets/product-epson-1080.png');
  assert.deepEqual(JSON.parse(JSON.stringify(valid.specs)), [['Sensor', 'Full frame']]);

  assert.equal(Store.normalizeProduct({ id: 'bad', name: 'Bad', dailyRate: 0 }), null);
  assert.equal(Store.normalizeProduct({ id: '', name: 'No ID', dailyRate: 500 }), null);
});

test('session helpers store and validate user roles safely', () => {
  const { Store, localStorage } = loadRentitStore();
  assert.equal(Store.getSession(), null);

  Store.saveSession('Admin User', 'admin@rentit.in', 'admin');
  assert.deepEqual(JSON.parse(JSON.stringify(Store.getSession())), {
    name: 'Admin User',
    email: 'admin@rentit.in',
    role: 'admin',
  });

  Store.saveSession('Regular User', 'user@rentit.in', 'arbitrary-role');
  assert.equal(Store.getSession().role, 'user');

  localStorage.setItem('rentit_demo_user', '{corrupt-json');
  assert.equal(Store.getSession(), null);
});

test('normalizeSiteConfig preserves defaults, sanitizes images, and drops unknown keys', () => {
  const { Store } = loadRentitStore();
  const cfg = Store.normalizeSiteConfig({
    maintenanceMode: true,
    brand: { wordmark: 'rentIT Pro', extraEvilKey: 'ignored' },
    home: { heroImage: 'javascript:alert(1)' },
  });

  assert.equal(cfg.maintenanceMode, true);
  assert.equal(cfg.brand.wordmark, 'rentIT Pro');
  assert.equal('extraEvilKey' in cfg.brand, false);
  assert.equal(cfg.home.heroImage, './assets/hero-gear.png');
});

test('apiRequest sends X-CSRFToken on mutating requests and parses DRF detail errors', async () => {
  const calls = [];
  const { Store } = loadRentitStore({
    apiBase: 'http://127.0.0.1:8000',
    cookie: 'sessionid=abc; csrftoken=csrf_12345',
    async fetch(url, opts) {
      calls.push({ url, opts });
      return {
        ok: false,
        status: 403,
        async json() {
          return { detail: 'Authentication credentials were not provided.' };
        },
      };
    },
  });

  await assert.rejects(
    () => Store.apiRequest('/api/orders/', { method: 'POST', body: '{}' }),
    /Authentication credentials were not provided\./
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].opts.credentials, 'include');
  assert.equal(calls[0].opts.headers['X-CSRFToken'], 'csrf_12345');
});

test('all local HTML href/src asset links resolve and public pages do not expose admin routes', () => {
  const htmlFiles = fs.readdirSync(frontendDir).filter((f) => f.endsWith('.html'));
  assert.ok(htmlFiles.includes('index.html'));

  for (const file of htmlFiles) {
    const content = fs.readFileSync(path.join(frontendDir, file), 'utf8');
    const matches = content.matchAll(/(?:href|src)=["'](\.\/[^"']+)["']/g);
    for (const match of matches) {
      const cleanRel = match[1].replace(/[?#].*$/, '');
      const target = path.join(frontendDir, cleanRel);
      assert.ok(fs.existsSync(target), `${file} references missing path: ${match[1]}`);
    }

    if (file !== 'admin.html') {
      assert.equal(
        /admin\.html|admin\.js|admin\.css/.test(content),
        false,
        `Public page ${file} must not link to admin files`
      );
    }
  }
});

test('pricing recommendation keeps rental costs fair and rejects unreasonable rates', () => {
  const { Store } = loadRentitStore();
  const projectorPricing = Store.calculateRecommendedPricing({
    marketValue: 48000,
    category: 'projectors',
    condition: 'VERY_GOOD',
    ageMonths: 12,
  });
  assert.ok(projectorPricing.recommended15Day < 48000 * 0.15);
  assert.ok(projectorPricing.securityDeposit > 0);

  const high = Store.calculateRecommendedPricing({
    marketValue: 48000,
    category: 'projectors',
    condition: 'VERY_GOOD',
    ageMonths: 12,
    proposedDailyRate: 2500,
  });
  assert.equal(high.isUnreasonable, true);
});

test('compare helper strictly rejects mixing different product categories', () => {
  const { Store } = loadRentitStore();
  const addedLaptop = Store.toggleCompareId('macbook-air-m3');
  assert.equal(addedLaptop.added, true);

  const mixedProjector = Store.toggleCompareId('epson-home-cinema-1080');
  assert.equal(mixedProjector.added, false);
  assert.equal(mixedProjector.categoryConflict, true);

  const sameCategory = Store.toggleCompareId('thinkpad-x1-carbon-gen12');
  assert.equal(sameCategory.added, true);
});

test('UI templates remove View buttons on cards, enforce multi-image upload, and use end-date checkout', () => {
  const listHtml = fs.readFileSync(path.join(frontendDir, 'list-device.html'), 'utf8');
  assert.equal(/id="list-upload-grid"/.test(listHtml), true);
  assert.equal(/id="list-image"/.test(listHtml), false);

  const cartHtml = fs.readFileSync(path.join(frontendDir, 'cart.html'), 'utf8');
  assert.equal(/id="cart-end-date"/.test(cartHtml), true);
  assert.equal(/id="cart-start-date"/.test(cartHtml), false);

  const scriptSrc = fs.readFileSync(path.join(frontendDir, 'script.js'), 'utf8');
  const cardFnStart = scriptSrc.indexOf('function renderProductCardHtml');
  const cardFnEnd = scriptSrc.indexOf('function wireProductCardGrid');
  const cardSnippet = scriptSrc.slice(cardFnStart, cardFnEnd);
  assert.ok(cardFnStart !== -1 && cardFnEnd > cardFnStart);
  assert.equal(cardSnippet.includes('>View</a>'), false);
  assert.equal(cardSnippet.includes('data-card-href='), true);
});
