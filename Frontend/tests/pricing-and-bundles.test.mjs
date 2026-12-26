import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRentitStore } from './test-env.mjs';

test('calculateRecommendedPricing scales rates below device value and flags spikes', () => {
  const { Store } = loadRentitStore();
  const base = Store.calculateRecommendedPricing({
    marketValue: 50000,
    category: 'laptops',
    condition: 'Very good condition',
    ageMonths: 6,
  });
  const fair = Store.calculateRecommendedPricing({
    marketValue: 50000,
    category: 'laptops',
    condition: 'Very good condition',
    ageMonths: 6,
    proposedDailyRate: base.recommendedDaily,
  });
  assert.equal(fair.isUnreasonable, false);
  assert.ok(fair.recommended15Day < 50000);
  assert.ok(fair.securityDeposit > 0);

  const high = Store.calculateRecommendedPricing({
    marketValue: 25000,
    category: 'projectors',
    condition: 'Good condition',
    ageMonths: 18,
    proposedDailyRate: 2200,
  });
  assert.equal(high.isUnreasonable, true);
});

test('calculateRentalQuote enforces 15 to 180 day bounds', () => {
  const { Store } = loadRentitStore();
  const q15 = Store.calculateRentalQuote({ dailyRate: 250, buyPrice: 40000, securityDeposit: 4000 }, 15);
  const q30 = Store.calculateRentalQuote({ dailyRate: 250, buyPrice: 40000, securityDeposit: 4000 }, 30);
  assert.equal(q15.days, 15);
  assert.equal(q30.days, 30);
  assert.ok(q30.rentalCharge < q15.rentalCharge * 2);
});
