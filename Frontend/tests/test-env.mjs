import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export const frontendDir = path.resolve(process.cwd(), 'Frontend');

export function createStorageMock() {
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

export function loadRentitStore(overrides = {}) {
  const localStorage = createStorageMock();
  const window = { location: { search: '', href: '' } };
  window.window = window;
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
  let code = fs.readFileSync(path.join(frontendDir, 'script.js'), 'utf8');
  if (overrides.apiBase) {
    code = code.replace("apiBase: '',", `apiBase: '${overrides.apiBase}',`);
  }
  vm.runInNewContext(code, context, { filename: 'Frontend/script.js' });
  return { Store: window.RentitStore, window, localStorage };
}
