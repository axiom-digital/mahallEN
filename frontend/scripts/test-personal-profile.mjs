import assert from 'node:assert/strict';
import {
  DEFAULT_PERSONAL_PROFILE,
  PROFILE_PRESETS,
  computeDynamicProfileWeights,
  profilePayloadForApi,
  sanitizePersonalProfile,
} from '../src/personalProfile.mjs';

// 1. All presets sanitize cleanly and weights always sum to 100
for (const preset of PROFILE_PRESETS) {
  const clean = sanitizePersonalProfile(preset.profile);
  assert.ok(clean, `Preset ${preset.id} must sanitize`);
  const weights = computeDynamicProfileWeights(clean);
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  assert.equal(sum, 100, `Weights for ${preset.id} must sum to 100 (got ${sum})`);
}

// 2. Flexible budget / upscale drops rent weight drastically
const upscale = PROFILE_PRESETS.find((p) => p.id === 'upscale_comfort');
const upscaleWeights = computeDynamicProfileWeights(upscale.profile);
assert.ok(upscaleWeights.rent <= 6, `Expected upscale rent weight <= 6, got ${upscaleWeights.rent}`);

// 3. Invalid inputs are safely clamped/dropped
const messy = sanitizePersonalProfile({
  household: 'invalid',
  child_ages: ['preschool'],
  pets: ['none', 'dog', 'dog'],
  housing: { room_type: '9+1', budget_sensitivity: 'strict', monthly_budget_tl: 500 },
  priorities: ['earthquake', 'air_quality', 'sports_outdoors', 'walkable_daily'],
  dealbreakers: ['over_budget', 'poor_air_quality', 'nightlife_noise'],
  daily_destination: '  Kampüs  ',
});
assert.equal(messy.household, 'solo');
assert.deepEqual(messy.child_ages, []);
assert.deepEqual(messy.pets, ['dog']);
assert.equal(messy.housing.room_type, 'any');
assert.equal(messy.housing.monthly_budget_tl, null);
assert.equal(messy.priorities.length, 3);
assert.equal(messy.dealbreakers.length, 2);
assert.equal(messy.daily_destination, 'Kampüs');

// 4. API payload turns empty daily_destination into null
const payload = profilePayloadForApi(DEFAULT_PERSONAL_PROFILE);
assert.equal(payload.daily_destination, null);

console.log('test-personal-profile: all checks passed');
