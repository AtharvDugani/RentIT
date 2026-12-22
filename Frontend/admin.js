// RentIT Admin & Superadmin Controller (only loaded by admin.html)
(function () {
  const Store = window.RentitStore;
  if (!Store) return;

  const gateEl = document.getElementById('admin-gate');
  const gateTitleEl = document.getElementById('admin-gate-title');
  const gateMsgEl = document.getElementById('admin-gate-msg');
  const gateActionsEl = document.getElementById('admin-gate-actions');
  const appEl = document.getElementById('admin-app');

  let currentSession = null;
  let products = [];
  let siteConfig = Store.DEFAULT_SITE_CONFIG;
  let editingProductId = null;
  let idTouched = false;
  let confirmCallback = null;
  let toastTimer = null;

  function showToast(message, isError = false) {
    const toast = document.getElementById('admin-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('admin-toast--error', Boolean(isError));
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  function showDeniedGate(title, message) {
    if (appEl) appEl.hidden = true;
    if (gateEl) gateEl.hidden = false;
    if (gateTitleEl) gateTitleEl.textContent = title;
    if (gateMsgEl) gateMsgEl.textContent = message;
    if (gateActionsEl) gateActionsEl.hidden = false;
  }

  async function verifyAdminAccess() {
    const apiBase = Store.getApiBase();
    if (apiBase) {
      try {
        const res = await Store.apiRequest('/api/admin/me', { method: 'GET' });
        const user = res?.user || res;
        if (!user || !user.email || !Store.isAdminRole(user.role)) {
          showDeniedGate(
            '403 — Access restricted',
            'Your account does not have admin or superadmin permissions.'
          );
          return null;
        }
        Store.saveSession(user.name || 'Admin', user.email, user.role);
        return { name: user.name || 'Admin', email: user.email, role: user.role };
      } catch (err) {
        if (err.status === 401) {
          window.location.replace('./login.html?next=admin');
          return null;
        }
        showDeniedGate(
          '403 — Authorization required',
          err.message || 'Unable to verify admin permissions with the server.'
        );
        return null;
      }
    }

    const session = Store.getSession();
    if (!session) {
      window.location.replace('./login.html?next=admin');
      return null;
    }
    if (!Store.isAdminRole(session.role)) {
      showDeniedGate(
        '403 — Access restricted',
        'Only admin or superadmin accounts can access this console.'
      );
      return null;
    }
    return session;
  }

  // Backend-ready data operations (REST API when apiBase is set, localStorage otherwise)
  const Backend = {
    async loadAll() {
      if (Store.getApiBase()) {
        const [prodRes, cfgRes] = await Promise.all([
          Store.apiRequest('/api/products?includeHidden=true', { method: 'GET' }),
          Store.apiRequest('/api/site-config', { method: 'GET' }),
        ]);
        const list = Array.isArray(prodRes)
          ? prodRes.map(Store.normalizeProduct).filter(Boolean)
          : [];
        products = list;
        siteConfig = Store.normalizeSiteConfig(cfgRes);
        Store.safeStorageSet(Store.PRODUCTS_KEY, products);
        Store.safeStorageSet(Store.SITE_CONFIG_KEY, siteConfig);
      } else {
        products = Store.getProducts(true);
        siteConfig = Store.getSiteConfig();
      }
    },

    async createProduct(product) {
      if (Store.getApiBase()) {
        const created = await Store.apiRequest('/api/products', {
          method: 'POST',
          body: JSON.stringify(product),
        });
        const normalized = Store.normalizeProduct(created || product);
        products.unshift(normalized);
        Store.safeStorageSet(Store.PRODUCTS_KEY, products);
        return normalized;
      }
      products.unshift(product);
      if (!Store.safeStorageSet(Store.PRODUCTS_KEY, products)) {
        throw new Error('Browser storage quota exceeded.');
      }
      return product;
    },

    async updateProduct(id, product) {
      if (Store.getApiBase()) {
        const updated = await Store.apiRequest(`/api/products/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(product),
        });
        const normalized = Store.normalizeProduct(updated || product);
        products = products.map((p) => (p.id === id ? normalized : p));
        Store.safeStorageSet(Store.PRODUCTS_KEY, products);
        return normalized;
      }
      products = products.map((p) => (p.id === id ? product : p));
      if (!Store.safeStorageSet(Store.PRODUCTS_KEY, products)) {
        throw new Error('Browser storage quota exceeded.');
      }
      return product;
    },

    async deleteProduct(id) {
      if (Store.getApiBase()) {
        await Store.apiRequest(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
      }
      products = products.filter((p) => p.id !== id);
      if (!Store.safeStorageSet(Store.PRODUCTS_KEY, products)) {
        throw new Error('Browser storage quota exceeded.');
      }
    },

    async saveSiteConfig(nextConfig) {
      const normalized = Store.normalizeSiteConfig(nextConfig);
      if (Store.getApiBase()) {
        const saved = await Store.apiRequest('/api/site-config', {
          method: 'PUT',
          body: JSON.stringify(normalized),
        });
        siteConfig = Store.normalizeSiteConfig(saved || normalized);
      } else {
        siteConfig = normalized;
      }
      if (!Store.safeStorageSet(Store.SITE_CONFIG_KEY, siteConfig)) {
        throw new Error('Browser storage quota exceeded.');
      }
      return siteConfig;
    },

    async factoryReset() {
      const defaultList = Store.DEFAULT_PRODUCTS.map(Store.normalizeProduct).filter(Boolean);
      const defaultCfg = Store.normalizeSiteConfig(Store.DEFAULT_SITE_CONFIG);
      if (Store.getApiBase()) {
        await Store.apiRequest('/api/admin/reset', { method: 'POST' });
      }
      products = defaultList;
      siteConfig = defaultCfg;
      Store.safeStorageSet(Store.PRODUCTS_KEY, products);
      Store.safeStorageSet(Store.SITE_CONFIG_KEY, siteConfig);
    },
  };

  function slugify(value) {
    return String(value ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  function renderStats() {
    const total = products.length;
    const live = products.filter((p) => p.published !== false).length;
    const hidden = total - live;
    const avg = total
      ? Math.round(products.reduce((sum, p) => sum + p.dailyRate, 0) / total)
      : 0;

    document.getElementById('stat-total').textContent = String(total);
    document.getElementById('stat-live').textContent = String(live);
    document.getElementById('stat-hidden').textContent = String(hidden);
    document.getElementById('stat-avg-rate').textContent = Store.formatInr(avg);
  }

  function renderProductsTable() {
    const tbody = document.getElementById('admin-products-tbody');
    if (!tbody) return;

    const q = (document.getElementById('admin-prod-search')?.value || '').trim().toLowerCase();
    const cat = document.getElementById('admin-prod-cat')?.value || 'all';
    const status = document.getElementById('admin-prod-status')?.value || 'all';

    const filtered = products.filter((p) => {
      if (cat !== 'all' && p.category !== cat) return false;
      if (status === 'live' && p.published === false) return false;
      if (status === 'hidden' && p.published !== false) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.id.toLowerCase().includes(q) &&
        !p.owner.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="body-muted">No product cards match your current filters.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((p) => {
        const isLive = p.published !== false;
        const safeImg = Store.escapeHtml(Store.sanitizeUrl(p.image));
        return `
          <tr data-product-id="${Store.escapeHtml(p.id)}">
            <td>
              <div class="admin-product-cell">
                <img src="${safeImg}" alt="${Store.escapeHtml(p.name)}" class="admin-product-thumb" />
                <div>
                  <strong style="display: block">${Store.escapeHtml(p.name)}</strong>
                  <span class="admin-field__hint">${Store.escapeHtml(p.id)} · ${Store.escapeHtml(p.owner)}</span>
                </div>
              </div>
            </td>
            <td>${Store.escapeHtml(p.categoryLabel)}</td>
            <td><strong>${Store.escapeHtml(Store.formatInr(p.dailyRate))}</strong> / day</td>
            <td>${Store.escapeHtml(Store.formatInr(p.buyPrice))}</td>
            <td>
              <span class="admin-status-badge ${isLive ? 'admin-status-badge--live' : 'admin-status-badge--hidden'}">
                ${isLive ? 'Published' : 'Hidden'}
              </span>
            </td>
            <td>
              <div class="admin-row-actions">
                <button type="button" class="btn-outline-sm" data-action="edit" data-id="${Store.escapeHtml(p.id)}">Edit</button>
                <button type="button" class="btn-outline-sm" data-action="toggle" data-id="${Store.escapeHtml(p.id)}">${isLive ? 'Hide' : 'Publish'}</button>
                <button type="button" class="btn-outline-sm" data-action="duplicate" data-id="${Store.escapeHtml(p.id)}">Copy</button>
                <button type="button" class="admin-btn-danger" data-action="delete" data-id="${Store.escapeHtml(p.id)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function appendSpecRow(label = '', val = '') {
    const container = document.getElementById('prod-specs-list');
    if (!container) return;

    const row = document.createElement('div');
    row.className = 'admin-spec-row';

    const labelInput = document.createElement('input');
    labelInput.type = 'text';
    labelInput.className = 'admin-input';
    labelInput.placeholder = 'Spec label (e.g. Display)';
    labelInput.value = String(label ?? '');

    const valInput = document.createElement('input');
    valInput.type = 'text';
    valInput.className = 'admin-input';
    valInput.placeholder = 'Value (e.g. 14″ OLED)';
    valInput.value = String(val ?? '');

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'admin-btn-danger';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => row.remove());

    row.append(labelInput, valInput, removeBtn);
    container.appendChild(row);
  }

  function updateImagePreview(rawUrl) {
    const preview = document.getElementById('prod-image-preview');
    if (!preview) return;
    preview.src = Store.sanitizeUrl(rawUrl, './assets/product-epson-1080.png');
  }

  function openProductModal(product = null) {
    const modal = document.getElementById('product-modal');
    const titleEl = document.getElementById('product-modal-title');
    const errEl = document.getElementById('product-form-error');
    const idInput = document.getElementById('prod-id');
    const specsList = document.getElementById('prod-specs-list');
    if (!modal || !idInput || !specsList) return;

    editingProductId = product ? product.id : null;
    idTouched = Boolean(product);
    if (errEl) errEl.hidden = true;
    titleEl.textContent = product ? `Edit: ${product.name}` : 'Push Product Card';

    document.getElementById('prod-name').value = product ? product.name : '';
    idInput.value = product ? product.id : '';
    idInput.readOnly = Boolean(product);
    document.getElementById('prod-cat').value = product ? product.category : 'laptops';
    document.getElementById('prod-condition').value = product ? product.condition : 'Like new condition';
    document.getElementById('prod-daily').value = product ? String(product.dailyRate) : '';
    document.getElementById('prod-buy').value = product ? String(product.buyPrice) : '0';
    document.getElementById('prod-short').value = product ? product.shortSpec : '';
    document.getElementById('prod-owner').value = product ? product.owner : 'RentIT Verified';
    document.getElementById('prod-rating').value = product ? product.rating : '★ 5.0 (1)';
    document.getElementById('prod-location').value = product ? product.location : 'Mumbai, IN';
    document.getElementById('prod-image').value = product ? product.image : './assets/product-macbook-air.png';
    document.getElementById('prod-image-preset').value = '';
    document.getElementById('prod-gallery').value =
      product && Array.isArray(product.gallery) ? product.gallery.join(', ') : '';
    document.getElementById('prod-notes').value = product ? product.notes : '';
    document.getElementById('prod-published').checked = product ? product.published !== false : true;

    updateImagePreview(document.getElementById('prod-image').value);

    specsList.innerHTML = '';
    const specs = product && Array.isArray(product.specs) && product.specs.length
      ? product.specs
      : [['Model', ''], ['Included', '']];
    specs.forEach(([k, v]) => appendSpecRow(k, v));

    modal.hidden = false;
  }

  function closeProductModal() {
    const modal = document.getElementById('product-modal');
    if (modal) modal.hidden = true;
    editingProductId = null;
  }

  function openConfirm(title, desc, onConfirm) {
    const modal = document.getElementById('confirm-modal');
    if (!modal) return;
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-desc').textContent = desc;
    confirmCallback = onConfirm;
    modal.hidden = false;
  }

  function closeConfirm() {
    const modal = document.getElementById('confirm-modal');
    if (modal) modal.hidden = true;
    confirmCallback = null;
  }

  function populateSiteConfigForm() {
    const form = document.getElementById('site-config-form');
    if (!form) return;
    form.querySelectorAll('[name]').forEach((input) => {
      const name = input.getAttribute('name') || '';
      if (input.type === 'checkbox') {
        input.checked = Boolean(siteConfig[name]);
        return;
      }
      if (name.includes('.')) {
        const [section, key] = name.split('.');
        input.value = siteConfig[section]?.[key] ?? '';
      } else {
        input.value = siteConfig[name] ?? '';
      }
    });
  }

  function readSiteConfigForm() {
    const form = document.getElementById('site-config-form');
    const draft = JSON.parse(JSON.stringify(siteConfig));
    form.querySelectorAll('[name]').forEach((input) => {
      const name = input.getAttribute('name') || '';
      if (input.type === 'checkbox') {
        draft[name] = input.checked;
        return;
      }
      if (name.includes('.')) {
        const [section, key] = name.split('.');
        if (!draft[section]) draft[section] = {};
        draft[section][key] = input.value;
      } else {
        draft[name] = input.value;
      }
    });
    return Store.normalizeSiteConfig(draft);
  }

  async function initSuperadminSection() {
    const lockedNote = document.getElementById('superadmin-locked-note');
    const controls = document.getElementById('superadmin-controls');
    const tbody = document.getElementById('superadmin-users-tbody');
    if (!lockedNote || !controls) return;

    const isSuper = currentSession.role === 'superadmin';
    lockedNote.hidden = isSuper;
    controls.hidden = !isSuper;
    if (!isSuper || !tbody) return;

    if (Store.getApiBase()) {
      try {
        const users = await Store.apiRequest('/api/admin/users', { method: 'GET' });
        if (Array.isArray(users) && users.length > 0) {
          tbody.innerHTML = users
            .map(
              (u) => `
              <tr>
                <td>${Store.escapeHtml(u.name)}</td>
                <td>${Store.escapeHtml(u.email)}</td>
                <td>
                  <select class="admin-select" data-user-role-id="${Store.escapeHtml(u.id)}">
                    <option value="user" ${u.role === 'user' ? 'selected' : ''}>user</option>
                    <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
                    <option value="superadmin" ${u.role === 'superadmin' ? 'selected' : ''}>superadmin</option>
                  </select>
                </td>
              </tr>
            `
            )
            .join('');
          return;
        }
      } catch (err) {
        showToast(err.message || 'Could not load users from backend.', true);
      }
    }

    tbody.innerHTML = `
      <tr>
        <td>${Store.escapeHtml(currentSession.name)}</td>
        <td>${Store.escapeHtml(currentSession.email)}</td>
        <td><span class="admin-role-pill admin-role-pill--super">SUPERADMIN</span></td>
      </tr>
    `;
  }

  function bindEvents() {
    // Tabs
    const tabBtns = document.querySelectorAll('.admin-tab-btn');
    const panels = document.querySelectorAll('.admin-tab-panel');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        tabBtns.forEach((b) => b.classList.toggle('admin-tab-btn--active', b === btn));
        panels.forEach((p) => {
          p.hidden = p.id !== `tab-${target}`;
        });
      });
    });

    // Sign out
    document.getElementById('admin-signout-btn')?.addEventListener('click', async () => {
      if (Store.getApiBase()) {
        try {
          await Store.apiRequest('/api/auth/logout', { method: 'POST' });
        } catch {
          // Clear session even if network call fails
        }
      }
      Store.clearSession();
      window.location.replace('./login.html');
    });

    // Product filters
    document.getElementById('admin-prod-search')?.addEventListener('input', renderProductsTable);
    document.getElementById('admin-prod-cat')?.addEventListener('change', renderProductsTable);
    document.getElementById('admin-prod-status')?.addEventListener('change', renderProductsTable);

    // Push product button
    document.getElementById('push-product-btn')?.addEventListener('click', () => openProductModal(null));
    document.getElementById('product-modal-close')?.addEventListener('click', closeProductModal);
    document.getElementById('product-cancel-btn')?.addEventListener('click', closeProductModal);
    document.getElementById('add-spec-row-btn')?.addEventListener('click', () => appendSpecRow('', ''));

    // Auto-slugify ID on create
    const nameInput = document.getElementById('prod-name');
    const idInput = document.getElementById('prod-id');
    idInput?.addEventListener('input', () => {
      idTouched = true;
    });
    nameInput?.addEventListener('input', () => {
      if (!editingProductId && !idTouched && idInput) {
        idInput.value = slugify(nameInput.value);
      }
    });

    // Image preset & live preview
    const imgInput = document.getElementById('prod-image');
    const imgPreset = document.getElementById('prod-image-preset');
    imgInput?.addEventListener('input', () => updateImagePreview(imgInput.value));
    imgPreset?.addEventListener('change', () => {
      if (imgPreset.value && imgInput) {
        imgInput.value = imgPreset.value;
        updateImagePreview(imgPreset.value);
      }
    });

    // Product form submit with strict validation & double-submit lock
    let savingProduct = false;
    document.getElementById('product-editor-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (savingProduct) return;

      const errEl = document.getElementById('product-form-error');
      const saveBtn = document.getElementById('product-save-btn');
      if (errEl) errEl.hidden = true;

      const rawName = document.getElementById('prod-name').value.trim();
      const rawId = slugify(document.getElementById('prod-id').value);
      const dailyRate = Number(document.getElementById('prod-daily').value);
      const buyPrice = Number(document.getElementById('prod-buy').value || 0);
      const rawImage = document.getElementById('prod-image').value.trim();
      const safeImage = Store.sanitizeUrl(rawImage, '');

      const showErr = (msg) => {
        if (errEl) {
          errEl.textContent = msg;
          errEl.hidden = false;
        }
      };

      if (!rawName || !rawId) return showErr('Product name and valid URL slug ID are required.');
      if (!Number.isFinite(dailyRate) || dailyRate < 1) {
        return showErr('Daily rental rate must be at least ₹1.');
      }
      if (!Number.isFinite(buyPrice) || buyPrice < 0) {
        return showErr('Purchase price must be ₹0 or greater.');
      }
      if (!safeImage) {
        return showErr('Enter a valid image path (./assets/...) or https:// URL.');
      }
      if (!editingProductId && products.some((p) => p.id === rawId)) {
        return showErr(`A product with ID "${rawId}" already exists. Use a unique slug.`);
      }

      const galleryList = document
        .getElementById('prod-gallery')
        .value.split(',')
        .map((s) => Store.sanitizeUrl(s, ''))
        .filter(Boolean);
      if (galleryList.length === 0) galleryList.push(safeImage);

      const specs = Array.from(document.querySelectorAll('#prod-specs-list .admin-spec-row'))
        .map((row) => {
          const inputs = row.querySelectorAll('input');
          return [inputs[0]?.value.trim() || '', inputs[1]?.value.trim() || ''];
        })
        .filter(([k, v]) => k && v);

      const existingProd = editingProductId
        ? products.find((p) => p.id === editingProductId)
        : null;

      const normalized = Store.normalizeProduct({
        id: rawId,
        name: rawName,
        category: document.getElementById('prod-cat').value,
        dailyRate,
        buyPrice,
        originalPrice: existingProd?.originalPrice || buyPrice || dailyRate * 120,
        ageMonths: existingProd?.ageMonths ?? 6,
        securityDeposit: existingProd?.securityDeposit || 0,
        condition: document.getElementById('prod-condition').value,
        shortSpec: document.getElementById('prod-short').value,
        owner: document.getElementById('prod-owner').value,
        rating: document.getElementById('prod-rating').value,
        location: document.getElementById('prod-location').value,
        image: safeImage,
        gallery: galleryList,
        specs,
        specDetails: existingProd?.specDetails || {},
        notes: document.getElementById('prod-notes').value,
        published: document.getElementById('prod-published').checked,
      });

      if (!normalized) return showErr('Invalid product details. Please check all fields.');

      savingProduct = true;
      if (saveBtn) saveBtn.disabled = true;
      try {
        if (editingProductId) {
          await Backend.updateProduct(editingProductId, normalized);
          showToast(`Updated "${normalized.name}".`);
        } else {
          await Backend.createProduct(normalized);
          showToast(`Pushed "${normalized.name}" to storefront.`);
        }
        closeProductModal();
        renderStats();
        renderProductsTable();
      } catch (err) {
        showErr(err.message || 'Could not save product.');
      } finally {
        savingProduct = false;
        if (saveBtn) saveBtn.disabled = false;
      }
    });

    // Table actions via delegation
    document.getElementById('admin-products-tbody')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      const product = products.find((p) => p.id === id);
      if (!product) return;

      if (action === 'edit') {
        openProductModal(product);
        return;
      }

      if (action === 'toggle') {
        try {
          const next = { ...product, published: product.published === false };
          await Backend.updateProduct(product.id, next);
          renderStats();
          renderProductsTable();
          showToast(next.published ? `Published "${product.name}".` : `Hidden "${product.name}".`);
        } catch (err) {
          showToast(err.message || 'Update failed.', true);
        }
        return;
      }

      if (action === 'duplicate') {
        const copyId = `${product.id}-copy-${Date.now().toString().slice(-4)}`;
        const copy = Store.normalizeProduct({
          ...product,
          id: copyId,
          name: `${product.name} (Copy)`,
          published: false,
        });
        if (!copy) return;
        try {
          await Backend.createProduct(copy);
          renderStats();
          renderProductsTable();
          showToast(`Created draft copy "${copy.name}".`);
        } catch (err) {
          showToast(err.message || 'Could not duplicate card.', true);
        }
        return;
      }

      if (action === 'delete') {
        openConfirm(
          'Delete product card?',
          `Remove "${product.name}" (${product.id}) permanently from the catalog?`,
          async () => {
            await Backend.deleteProduct(product.id);
            renderStats();
            renderProductsTable();
            showToast(`Deleted "${product.name}".`);
          }
        );
      }
    });

    // Website Content Form
    let savingConfig = false;
    document.getElementById('site-config-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (savingConfig) return;
      savingConfig = true;
      try {
        await Backend.saveSiteConfig(readSiteConfigForm());
        populateSiteConfigForm();
        showToast('Saved website content changes.');
      } catch (err) {
        showToast(err.message || 'Could not save website config.', true);
      } finally {
        savingConfig = false;
      }
    });

    // Export JSON
    document.getElementById('export-json-btn')?.addEventListener('click', () => {
      const payload = JSON.stringify({ products, siteConfig }, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rentit-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    // Import JSON with strict schema validation
    document.getElementById('import-json-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = Store.safeJsonParse(text, null);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Invalid JSON structure.');
        }
        if (Array.isArray(parsed.products)) {
          const validProducts = parsed.products.map(Store.normalizeProduct).filter(Boolean);
          if (validProducts.length === 0) throw new Error('No valid products found in file.');
          if (!Store.getApiBase()) {
            products = validProducts;
            Store.safeStorageSet(Store.PRODUCTS_KEY, products);
          } else {
            showToast('In Backend API mode, import via your backend seed endpoint.', true);
            return;
          }
        }
        if (parsed.siteConfig && typeof parsed.siteConfig === 'object') {
          await Backend.saveSiteConfig(parsed.siteConfig);
        }
        renderStats();
        renderProductsTable();
        populateSiteConfigForm();
        showToast('Imported catalog and website configuration.');
      } catch (err) {
        showToast(err.message || 'Import failed.', true);
      }
    });

    // Superadmin: user role change
    document.getElementById('superadmin-users-tbody')?.addEventListener('change', async (e) => {
      const sel = e.target.closest('select[data-user-role-id]');
      if (!sel || currentSession.role !== 'superadmin' || !Store.getApiBase()) return;
      const userId = sel.dataset.userRoleId;
      try {
        await Store.apiRequest(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
          method: 'PATCH',
          body: JSON.stringify({ role: sel.value }),
        });
        showToast('Updated user role.');
      } catch (err) {
        showToast(err.message || 'Failed to update user role.', true);
      }
    });

    // Superadmin: factory reset
    document.getElementById('factory-reset-btn')?.addEventListener('click', () => {
      if (currentSession.role !== 'superadmin') {
        showToast('Only superadmin accounts can run a factory reset.', true);
        return;
      }
      openConfirm(
        'Reset entire storefront?',
        'This restores the default 12 product cards and all default website copy.',
        async () => {
          await Backend.factoryReset();
          renderStats();
          renderProductsTable();
          populateSiteConfigForm();
          showToast('Storefront restored to defaults.');
        }
      );
    });

    // Confirmation modal
    let runningConfirm = false;
    document.getElementById('confirm-cancel-btn')?.addEventListener('click', closeConfirm);
    document.getElementById('confirm-ok-btn')?.addEventListener('click', async () => {
      if (runningConfirm || typeof confirmCallback !== 'function') return;
      runningConfirm = true;
      try {
        await confirmCallback();
        closeConfirm();
      } catch (err) {
        showToast(err.message || 'Action failed.', true);
      } finally {
        runningConfirm = false;
      }
    });

    // Escape closes open modals cleanly
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeProductModal();
        closeConfirm();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const session = await verifyAdminAccess();
    if (!session) return;
    currentSession = session;

    const badge = document.getElementById('admin-role-badge');
    if (badge) {
      badge.textContent = session.role === 'superadmin' ? 'SUPERADMIN' : 'ADMIN';
      badge.classList.toggle('admin-role-pill--super', session.role === 'superadmin');
    }
    const userLabel = document.getElementById('admin-user-label');
    if (userLabel) userLabel.textContent = `${session.name} (${session.email})`;

    const modePill = document.getElementById('backend-mode-pill');
    if (modePill) {
      modePill.textContent = Store.getApiBase()
        ? `Backend API: ${Store.getApiBase()}`
        : 'Local Frontend Store';
    }

    await Backend.loadAll();
    renderStats();
    renderProductsTable();
    populateSiteConfigForm();
    await initSuperadminSection();
    bindEvents();

    if (gateEl) gateEl.hidden = true;
    if (appEl) appEl.hidden = false;
  });
})();
