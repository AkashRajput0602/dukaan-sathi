export class ApiError extends Error {
  constructor(message, { code = 'ERROR', status = 0, data = null } = {}) { super(message); this.code = code; this.status = status; this.data = data; }
}
let token = null, onSignedOut = () => {};
export const setToken = (t) => { token = t; };
export const whenSignedOut = (fn) => { onSignedOut = fn; };

async function request(path, { method = 'GET', body, params, raw } = {}) {
  const qs = params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)) : '';
  let res;
  try {
    res = await fetch(`/api${path}${qs}`, {
      method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(raw ? { 'Content-Type': raw.type || 'audio/webm' } : body ? { 'Content-Type': 'application/json' } : {}) },
      body: raw ?? (body ? JSON.stringify(body) : undefined),
    });
  } catch { throw new ApiError('No connection to the server. Nothing was lost: please try again.', { code: 'NETWORK' }); }
  if (res.ok && res.headers.get('content-type')?.startsWith('audio/')) return res.blob();
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onSignedOut();
    throw new ApiError(data?.message || `Request failed (${res.status})`, { code: data?.error || 'HTTP_' + res.status, status: res.status, data });
  }
  return data;
}
const post = (path, body = {}) => request(path, { method: 'POST', body });

export const api = {
  config: () => request('/config'), me: () => request('/me'), changes: () => request('/changes'),
  register: (b) => post('/auth/register', b), login: (b) => post('/auth/login', b), logout: () => post('/auth/logout'),
  updateBusiness: (body) => request('/business', { method: 'PATCH', body }),
  products: (params) => request('/products', { params }), product: (id) => request(`/products/${id}`), suggestions: () => request('/products/suggestions'),
  createProduct: (b) => post('/products', b), updateProduct: (id, body) => request(`/products/${id}`, { method: 'PATCH', body }),
  productHistory: (id) => request(`/products/${id}/history`), linkBarcode: (id, b) => post(`/products/${id}/barcodes`, b), importProducts: (rows) => post('/products/import', { rows }),
  barcode: (code) => request(`/barcodes/${encodeURIComponent(code)}`),
  listTransactions: (params) => request('/transactions', { params }), transaction: (id) => request(`/transactions/${id}`),
  createTransaction: (b) => post('/transactions', b), correct: (id, b) => post(`/transactions/${id}/correct`, b), reverse: (id) => post(`/transactions/${id}/reverse`),
  listCustomers: () => request('/customers'), createCustomer: (b) => post('/customers', b), getCustomer: (id) => request(`/customers/${id}`),
  period: (params) => request('/reports/period', { params }), inventoryReport: () => request('/reports/inventory'), insights: () => request('/insights'),
  say: (b) => post('/assistant/text', b), hear: (blob, params) => request('/assistant/audio', { method: 'POST', raw: blob, params }),
  assistant: (action, b) => post(`/assistant/${action}`, b), speak: (text, language) => post('/assistant/speak', { text, language }),
  seedDemo: () => post('/demo'), clearDemo: () => request('/demo', { method: 'DELETE' }),
};
