/**
 * js/api.js
 * Pembungkus fetch untuk semua panggilan API.
 * Menyisipkan token otomatis dari localStorage.
 */

async function api(path, opts = {}) {
  const token = localStorage.getItem('kd_token');
  const headers = { ...(opts.headers || {}) };
  if (!(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = 'Bearer ' + token;

  let body;
  if (opts.body instanceof FormData) body = opts.body;
  else if (opts.body !== undefined && opts.body !== null) body = JSON.stringify(opts.body);

  let res;
  try {
    res = await fetch(path, { ...opts, headers, body });
  } catch (err) {
    throw new Error('Tidak dapat terhubung ke server.');
  }

  let data;
  try {
    data = await res.json();
  } catch (err) {
    throw new Error('Respons server tidak valid.');
  }

  if (!res.ok) {
    const msg = data && data.error ? data.error : `Terjadi kesalahan (${res.status}).`;
    throw new Error(msg);
  }
  return data;
}

const Api = {
  register(payload) { return api('/api/auth/register', { method: 'POST', body: payload }); },
  login(payload) { return api('/api/auth/login', { method: 'POST', body: payload }); },
  logout() { return api('/api/auth/logout', { method: 'POST' }); },
  me() { return api('/api/auth/me'); },

  dashboard() { return api('/api/users/dashboard'); },
  updateProfile(payload) { return api('/api/users/me', { method: 'PUT', body: payload }); },
  allUsers() { return api('/api/users'); },

  kasStats() { return api('/api/kas/stats'); },
  kasMine() { return api('/api/kas/mine'); },
  kasAdmin(status) { return api('/api/kas/admin' + (status ? '?status=' + status : '')); },
  storKas(formData) { return api('/api/kas', { method: 'POST', body: formData }); },
  approveKas(id) { return api(`/api/kas/${id}/approve`, { method: 'POST' }); },
  rejectKas(id) { return api(`/api/kas/${id}/reject`, { method: 'POST' }); },

  getSettings() { return api('/api/settings'); },
  updateSettings(payload) { return api('/api/settings', { method: 'PUT', body: payload }); },
  uploadQris(formData) { return api('/api/settings/qris', { method: 'POST', body: formData }); }
};
