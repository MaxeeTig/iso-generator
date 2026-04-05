export class ApiError extends Error {
  constructor(message, { entry, entries } = {}) {
    super(message)
    this.name = 'ApiError'
    this.entry = entry
    this.entries = entries
  }
}

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
    body: options.body != null ? JSON.stringify(options.body) : undefined,
  })
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { raw: text }
  }
  if (!res.ok) {
    const msg = data?.error || res.statusText || 'Request failed'
    throw new ApiError(msg, { entry: data?.entry, entries: data?.entries })
  }
  return data
}

export const api = {
  health: () => request('/api/health'),
  getScenarios: () => request('/api/scenarios'),
  getSettings: () => request('/api/settings'),
  putSettings: (body) => request('/api/settings', { method: 'PUT', body }),
  getCardProfiles: () => request('/api/profiles/cards'),
  createCardProfile: (body) => request('/api/profiles/cards', { method: 'POST', body }),
  updateCardProfile: (id, body) => request(`/api/profiles/cards/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  deleteCardProfile: (id) => request(`/api/profiles/cards/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getMerchantProfiles: () => request('/api/profiles/merchants'),
  createMerchantProfile: (body) => request('/api/profiles/merchants', { method: 'POST', body }),
  updateMerchantProfile: (id, body) => request(`/api/profiles/merchants/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  deleteMerchantProfile: (id) => request(`/api/profiles/merchants/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getTransactions: (limit) => request(`/api/transactions?limit=${limit || 200}`),
  clearTransactions: () => request('/api/transactions', { method: 'DELETE' }),
  getSession: () => request('/api/session'),
  signOn: () => request('/api/session/sign-on', { method: 'POST', body: {} }),
  signOff: () => request('/api/session/sign-off', { method: 'POST', body: {} }),
  execute: (scenarioNames) => request('/api/execute', { method: 'POST', body: { scenarioNames } }),
}
