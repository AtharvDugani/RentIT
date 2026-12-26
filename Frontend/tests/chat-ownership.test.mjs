import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { frontendDir, loadRentitStore } from './test-env.mjs';

test('normalizeProduct preserves ownership metadata and availability flags', () => {
  const { Store } = loadRentitStore();
  const item = Store.normalizeProduct({
    id: 'macbook-neo-1',
    name: 'MacBook Neo',
    category: 'laptops',
    dailyRate: 210,
    buyPrice: 65000,
    owner: 'Ishan',
    ownerId: 42,
    ownerEmail: 'ishan@rentit.in',
    available: false,
  });
  assert.equal(item.ownerId, 42);
  assert.equal(item.ownerEmail, 'ishan@rentit.in');
  assert.equal(item.available, false);
});

test('device.html uses unified owner controls without separate chat modal', () => {
  const deviceHtml = fs.readFileSync(path.join(frontendDir, 'device.html'), 'utf8');
  assert.match(deviceHtml, /id="device-owner-controls"/);
  assert.match(deviceHtml, /id="device-renter-actions"/);
  assert.equal(deviceHtml.includes('id="device-chat-modal"'), false);
});
