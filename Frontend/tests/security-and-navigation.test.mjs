import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRentitStore } from './test-env.mjs';

test('XSS helpers neutralize script payloads and unsafe URLs', () => {
  const { Store } = loadRentitStore();
  assert.equal(Store.escapeHtml('<img onerror="alert(1)">'), '&lt;img onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(Store.sanitizeUrl('javascript:alert(1)', './assets/fallback.png'), './assets/fallback.png');
  assert.equal(Store.sanitizeUrl('https://res.cloudinary.com/demo/image/upload/a.png'), 'https://res.cloudinary.com/demo/image/upload/a.png');
});

test('role and session helpers isolate admin access strictly', () => {
  const { Store } = loadRentitStore();
  assert.equal(Store.isAdminRole('user'), false);
  assert.equal(Store.isAdminRole('admin'), true);
  assert.equal(Store.isAdminRole('superadmin'), true);

  Store.saveSession('Test User', 'test@rentit.in', 'user', 2500);
  const s = Store.getSession();
  assert.equal(s.email, 'test@rentit.in');
  assert.equal(s.role, 'user');
});
