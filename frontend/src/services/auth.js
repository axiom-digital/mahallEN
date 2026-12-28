const BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';
export const AUTH_TOKEN_KEY = 'mahallen_auth_token_v1';

export function getAuthToken() {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    /* ignore storage errors */
  }
}

export function getAuthHeaders() {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function authRequest(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...getAuthHeaders(),
    ...(options.headers || {}),
  };
  const response = await fetch(`${BASE}${path}`, { ...options, headers });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = body?.detail;
    const message =
      typeof detail === 'string'
        ? detail
        : typeof detail?.message === 'string'
          ? detail.message
          : 'İşlem tamamlanamadı. Tekrar deneyebilirsin.';
    const error = new Error(message);
    error.status = response.status;
    error.code = typeof detail === 'object' ? detail?.code || null : null;
    throw error;
  }
  return body;
}

export async function fetchMe() {
  return authRequest('/auth/me', { method: 'GET' });
}

export async function loginAccount(email, password) {
  return authRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function registerAccount(name, email, password) {
  return authRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

export async function demoLogin(tier, { resetTrial = false } = {}) {
  return authRequest('/auth/demo', {
    method: 'POST',
    body: JSON.stringify({ tier, reset_trial: resetTrial }),
  });
}

export async function logoutAccount() {
  try {
    await authRequest('/auth/logout', { method: 'POST' });
  } catch {
    /* local logout always succeeds */
  }
}

export async function saveRemoteProfile(profile) {
  return authRequest('/me/profile', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}

export async function clearRemoteProfile() {
  return authRequest('/me/profile', { method: 'DELETE' });
}

export async function updateAccountPlan(plan, { resetTrial = false } = {}) {
  return authRequest('/me/plan', {
    method: 'POST',
    body: JSON.stringify({ plan, reset_trial: resetTrial }),
  });
}
