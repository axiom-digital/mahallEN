import { getAuthHeaders } from './auth';

const BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function request(path, options) {
  const response = await fetch(`${BASE}/places${path}`, options);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = body?.detail;
    const message =
      typeof detail === 'string'
        ? detail
        : typeof detail?.message === 'string'
          ? detail.message
          : 'Bağlantı kurulamadı. Tekrar deneyebilirsin.';
    const error = new Error(message);
    error.status = response.status;
    error.code = typeof detail === 'object' ? detail?.code || null : null;
    throw error;
  }
  return { data: body, cache: response.headers.get('X-Cache') };
}

export async function searchPlaces(query, signal) {
  return (await request(`/search?q=${encodeURIComponent(query.trim())}`, { signal })).data;
}

export async function suggestPlaces(query, signal) {
  return (await request(`/suggest?q=${encodeURIComponent(query.trim())}`, { signal })).data;
}

export async function getPlace(id, signal) {
  return (await request(`/${encodeURIComponent(id)}`, { signal })).data;
}

export async function openPlaceReport(id, signal, onPrepare = () => {}, onProgress = () => {}, { forceRefresh = false } = {}) {
  const path = `/${encodeURIComponent(id)}/report`;
  if (!forceRefresh) {
    try {
      return await request(path, { signal });
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }
  onPrepare();
  onProgress('research');
  let timer;
  let stopped = false;
  const poll = async () => {
    try {
      const result = await request(`${path}/status`, { signal });
      if (!stopped && !signal?.aborted && ['research', 'extraction', 'writing', 'ready'].includes(result.data.phase)) onProgress(result.data.phase);
    } catch { /* Progress failure must not discard a successful report request. */ }
    if (!stopped && !signal?.aborted) timer = setTimeout(poll, 1200);
  };
  timer = setTimeout(poll, 600);
  try {
    const postPath = forceRefresh ? `${path}?refresh=true` : path;
    return await request(postPath, { method: 'POST', signal });
  } finally {
    stopped = true;
    clearTimeout(timer);
  }
}

export async function askReport(id, question, history, { signal, personalProfile } = {}) {
  const payload = { question, history };
  if (personalProfile) {
    payload.personal_profile = personalProfile;
  }
  const result = await request(`/${encodeURIComponent(id)}/chat`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  return result.data;
}

export async function fetchPersonalizedReport(id, profile, { signal } = {}) {
  const result = await request(`/${encodeURIComponent(id)}/personalized`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(profile),
  });
  return result.data;
}

export async function fetchPersonalizedBriefing(id, profile, { signal } = {}) {
  const result = await request(`/${encodeURIComponent(id)}/personalized/briefing`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(profile),
  });
  return result.data;
}
