const BASE = '/api';

let authToken = null;

export function setAuthToken(token) {
  authToken = token;
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body.error) message = body.error;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(message);
  }

  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  registerOptions: (username) => request('/auth/register/options', { method: 'POST', body: JSON.stringify({ username }) }),
  registerVerify: (payload) => request('/auth/register/verify', { method: 'POST', body: JSON.stringify(payload) }),
  loginOptions: (username) => request('/auth/login/options', { method: 'POST', body: JSON.stringify({ username }) }),
  loginVerify: (payload) => request('/auth/login/verify', { method: 'POST', body: JSON.stringify(payload) }),

  listItems: () => request('/vault/items'),
  createItem: (type, encryptedData) => request('/vault/items', { method: 'POST', body: JSON.stringify({ type, encryptedData }) }),
  updateItem: (id, encryptedData) => request(`/vault/items/${id}`, { method: 'PUT', body: JSON.stringify({ encryptedData }) }),
  deleteItem: (id) => request(`/vault/items/${id}`, { method: 'DELETE' }),

  auditLog: () => request('/audit'),
};
