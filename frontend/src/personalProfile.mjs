export const PERSONAL_PROFILE_STORAGE_KEY = 'mahallen_personal_profile_v1';

export const DEFAULT_PERSONAL_PROFILE = {
  schema_version: 1,
  label: 'Kişisel Profilim',
  household: 'solo',
  child_ages: [],
  pets: [],
  commute_mode: 'public_transit',
  housing: {
    room_type: 'any',
    budget_sensitivity: 'balanced',
    monthly_budget_tl: null,
  },
  atmosphere: 'balanced',
  priorities: [],
  dealbreakers: [],
  daily_destination: '',
};

export const PROFILE_PRESETS = [
  {
    id: 'dog_remote',
    code: 'P1',
    name: 'Köpekli Remote Çalışan',
    tag: 'Köpek · Evden · Sakin',
    profile: {
      schema_version: 1,
      label: 'Köpekli Remote Çalışan',
      household: 'couple',
      child_ages: [],
      pets: ['dog'],
      commute_mode: 'remote_hybrid',
      housing: {
        room_type: '2+1',
        budget_sensitivity: 'balanced',
        monthly_budget_tl: 38000,
      },
      atmosphere: 'quiet',
      priorities: ['air_quality', 'sports_outdoors'],
      dealbreakers: ['nightlife_noise'],
      daily_destination: '',
    },
  },
  {
    id: 'family_kids',
    code: 'P2',
    name: '2 Çocuklu Aile',
    tag: 'Kreş & İlkokul · Araç · Deprem',
    profile: {
      schema_version: 1,
      label: '2 Çocuklu Aile',
      household: 'family_with_kids',
      child_ages: ['preschool', 'primary_middle'],
      pets: [],
      commute_mode: 'private_car',
      housing: {
        room_type: '3+1',
        budget_sensitivity: 'balanced',
        monthly_budget_tl: 45000,
      },
      atmosphere: 'quiet',
      priorities: ['earthquake', 'healthcare_elderly', 'air_quality'],
      dealbreakers: ['high_earthquake_risk', 'poor_air_quality'],
      daily_destination: '',
    },
  },
  {
    id: 'upscale_comfort',
    code: 'P3',
    name: 'Konfor & Prestij Odaklı',
    tag: 'Bütçe Esnek · Üst Segment',
    profile: {
      schema_version: 1,
      label: 'Konfor & Prestij Odaklı',
      household: 'couple',
      child_ages: [],
      pets: [],
      commute_mode: 'remote_hybrid',
      housing: {
        room_type: '2+1',
        budget_sensitivity: 'flexible_quality',
        monthly_budget_tl: null,
      },
      atmosphere: 'upscale',
      priorities: ['air_quality', 'sports_outdoors'],
      dealbreakers: ['poor_air_quality'],
      daily_destination: '',
    },
  },
  {
    id: 'budget_student',
    code: 'P4',
    name: 'Bütçe Odaklı Öğrenci',
    tag: '1+1 · Sıkı Bütçe · Toplu Taşıma',
    profile: {
      schema_version: 1,
      label: 'Bütçe Odaklı Öğrenci',
      household: 'roommates',
      child_ages: [],
      pets: [],
      commute_mode: 'public_transit',
      housing: {
        room_type: '1+1',
        budget_sensitivity: 'strict',
        monthly_budget_tl: 22000,
      },
      atmosphere: 'lively',
      priorities: ['walkable_daily'],
      dealbreakers: ['over_budget'],
      daily_destination: 'Kampüs',
    },
  },
];

const VALID_HOUSEHOLDS = new Set(['solo', 'couple', 'roommates', 'family_with_kids']);
const VALID_CHILD_AGES = new Set(['preschool', 'primary_middle', 'high_school']);
const VALID_PETS = new Set(['none', 'dog', 'cat']);
const VALID_COMMUTE = new Set(['remote_hybrid', 'public_transit', 'private_car']);
const VALID_ROOMS = new Set(['any', '1+0', '1+1', '2+0', '2+1', '3+1', '4+1']);
const VALID_BUDGET_SENS = new Set(['strict', 'balanced', 'flexible_quality']);
const VALID_ATMOSPHERE = new Set(['quiet', 'balanced', 'lively', 'upscale']);
const VALID_PRIORITIES = new Set(['earthquake', 'air_quality', 'healthcare_elderly', 'sports_outdoors', 'walkable_daily']);
const VALID_DEALBREAKERS = new Set(['over_budget', 'high_earthquake_risk', 'poor_air_quality', 'nightlife_noise']);

export function sanitizePersonalProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const household = VALID_HOUSEHOLDS.has(raw.household) ? raw.household : 'solo';
  const child_ages =
    household === 'family_with_kids' && Array.isArray(raw.child_ages)
      ? [...new Set(raw.child_ages.filter((v) => VALID_CHILD_AGES.has(v)))]
      : [];
  const rawPets = Array.isArray(raw.pets) ? [...new Set(raw.pets.filter((v) => VALID_PETS.has(v)))] : [];
  const pets = rawPets.filter((p) => p !== 'none');
  const commute_mode = VALID_COMMUTE.has(raw.commute_mode) ? raw.commute_mode : 'public_transit';

  const rawHousing = raw.housing && typeof raw.housing === 'object' ? raw.housing : {};
  const room_type = VALID_ROOMS.has(rawHousing.room_type) ? rawHousing.room_type : 'any';
  const budget_sensitivity = VALID_BUDGET_SENS.has(rawHousing.budget_sensitivity)
    ? rawHousing.budget_sensitivity
    : 'balanced';
  const parsedBudget = Number(rawHousing.monthly_budget_tl);
  const monthly_budget_tl =
    rawHousing.monthly_budget_tl !== '' &&
    rawHousing.monthly_budget_tl !== null &&
    rawHousing.monthly_budget_tl !== undefined &&
    Number.isFinite(parsedBudget) &&
    parsedBudget >= 1000 &&
    parsedBudget <= 2000000
      ? Math.round(parsedBudget)
      : null;

  const atmosphere = VALID_ATMOSPHERE.has(raw.atmosphere) ? raw.atmosphere : 'balanced';
  const priorities = Array.isArray(raw.priorities)
    ? [...new Set(raw.priorities.filter((v) => VALID_PRIORITIES.has(v)))].slice(0, 3)
    : [];
  const dealbreakers = Array.isArray(raw.dealbreakers)
    ? [...new Set(raw.dealbreakers.filter((v) => VALID_DEALBREAKERS.has(v)))].slice(0, 2)
    : [];
  const daily_destination =
    typeof raw.daily_destination === 'string' ? raw.daily_destination.trim().slice(0, 80) : '';
  const label =
    typeof raw.label === 'string' && raw.label.trim()
      ? raw.label.trim().slice(0, 80)
      : 'Kişisel Profilim';

  return {
    schema_version: 1,
    label,
    household,
    child_ages,
    pets,
    commute_mode,
    housing: {
      room_type,
      budget_sensitivity,
      monthly_budget_tl,
    },
    atmosphere,
    priorities,
    dealbreakers,
    daily_destination,
  };
}

export function profilePayloadForApi(profile) {
  const clean = sanitizePersonalProfile(profile);
  if (!clean) return null;
  return {
    ...clean,
    daily_destination: clean.daily_destination || null,
  };
}

export function loadSavedProfile() {
  try {
    const raw = window.localStorage.getItem(PERSONAL_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    return sanitizePersonalProfile(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function savePersonalProfile(profile) {
  const clean = sanitizePersonalProfile(profile);
  if (!clean) return null;
  try {
    window.localStorage.setItem(PERSONAL_PROFILE_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    /* ignore storage quota */
  }
  return clean;
}

export function clearPersonalProfile() {
  try {
    window.localStorage.removeItem(PERSONAL_PROFILE_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
}

export function listActivePersonalChecks(profile) {
  const clean = sanitizePersonalProfile(profile);
  if (!clean) return [];
  const items = [];
  if (clean.pets.includes('dog')) items.push('Park & Veteriner');
  else if (clean.pets.includes('cat')) items.push('Veteriner & Petshop');

  if (clean.household === 'family_with_kids') {
    const ages = clean.child_ages.length ? clean.child_ages : ['primary_middle'];
    if (ages.includes('preschool')) items.push('Kreş & Oyun parkı');
    if (ages.includes('primary_middle')) items.push('İlkokul / Ortaokul');
    if (ages.includes('high_school')) items.push('Lise & Ulaşım');
  }

  if (clean.commute_mode === 'remote_hybrid') items.push('Çalışma alanları');
  else if (clean.commute_mode === 'private_car') items.push('Otopark & Şarj');

  if (clean.housing.budget_sensitivity === 'flexible_quality') items.push('Esnek bütçe');
  else if (clean.housing.monthly_budget_tl) {
    items.push(`Bütçe ${clean.housing.monthly_budget_tl.toLocaleString('tr-TR')} TL`);
  }

  if (clean.atmosphere === 'quiet') items.push('Sakinlik kontrolü');
  else if (clean.atmosphere === 'upscale') items.push('Üst segment çevre');
  else if (clean.atmosphere === 'lively') items.push('Canlı sosyal alan');

  if (clean.priorities.includes('healthcare_elderly')) items.push('Hastane & Eczane');
  if (clean.priorities.includes('sports_outdoors')) items.push('Spor tesisi');
  if (clean.priorities.includes('walkable_daily')) items.push('Günlük market');
  if (clean.daily_destination) items.push(`Hedef: ${clean.daily_destination}`);
  return items;
}

/**
 * Mirrors backend personal_scoring.compute_dynamic_weights so the homepage rotary
 * ProfileModule dials animate immediately to the user's exact M5 weights.
 */
export function computeDynamicProfileWeights(profile) {
  const clean = sanitizePersonalProfile(profile);
  const w = { rent: 32, social: 28, news: 20, hazard: 10, transport: 10 };
  if (!clean) return w;

  const sens = clean.housing.budget_sensitivity;
  if (sens === 'strict') {
    w.rent += 12;
  } else if (sens === 'flexible_quality') {
    w.rent = 4;
    w.social += 12;
    w.news += 10;
    w.hazard += 6;
  }

  if (clean.commute_mode === 'public_transit') {
    w.transport += 18;
  } else if (clean.commute_mode === 'private_car') {
    w.transport = 6;
  } else if (clean.commute_mode === 'remote_hybrid') {
    w.transport = 6;
    w.social += 6;
  }

  if (clean.household === 'family_with_kids') {
    w.news += 8;
    w.hazard += 10;
    if (clean.child_ages.includes('high_school')) {
      w.transport += 8;
    }
  }

  if (clean.atmosphere === 'quiet') {
    w.news += 8;
    w.social = Math.max(12, w.social - 6);
  } else if (clean.atmosphere === 'lively') {
    w.social += 10;
  } else if (clean.atmosphere === 'upscale') {
    w.social += 10;
    w.news += 8;
    if (sens !== 'strict') {
      w.rent = Math.min(w.rent, 6);
    }
  }

  if (clean.priorities.includes('earthquake')) w.hazard += 14;
  if (clean.priorities.includes('walkable_daily') || clean.priorities.includes('sports_outdoors')) {
    w.social += 6;
  }
  if (clean.priorities.includes('healthcare_elderly')) {
    w.news += 5;
    w.transport += 4;
  }

  const keys = ['rent', 'social', 'news', 'hazard', 'transport'];
  const total = keys.reduce((acc, k) => acc + Math.max(0, w[k]), 0);
  if (total <= 0) return { rent: 32, social: 28, news: 20, hazard: 10, transport: 10 };

  const exact = Object.fromEntries(keys.map((k) => [k, (Math.max(0, w[k]) * 100) / total]));
  const floored = Object.fromEntries(keys.map((k) => [k, Math.floor(exact[k])]));
  let remainder = 100 - keys.reduce((acc, k) => acc + floored[k], 0);
  const order = [...keys].sort((a, b) => (exact[b] - floored[b]) - (exact[a] - floored[a]) || exact[b] - exact[a]);
  for (let i = 0; i < remainder; i += 1) {
    floored[order[i]] += 1;
  }
  return floored;
}
