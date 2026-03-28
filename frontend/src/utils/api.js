// src/utils/api.js
const BASE_URL = '/api';

class ApiClient {
  constructor() {
    this.accessToken = localStorage.getItem('accessToken');
    this.refreshToken = localStorage.getItem('refreshToken');
  }

  setTokens(accessToken, refreshToken) {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    localStorage.setItem('accessToken', accessToken);
    if (refreshToken) localStorage.setItem('refreshToken', refreshToken);
  }

  clearTokens() {
    this.accessToken = null;
    this.refreshToken = null;
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
  }

  async request(path, options = {}) {
    const url = `${BASE_URL}${path}`;
    const headers = {
      'Content-Type': 'application/json',
      ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
      ...options.headers,
    };

    const res = await fetch(url, { ...options, headers });

    if (res.status === 401) {
      const data = await res.json().catch(() => ({}));
      if (data.code === 'TOKEN_EXPIRED' && this.refreshToken) {
        const refreshed = await this.refreshAccessToken();
        if (refreshed) {
          // Retry with new token
          return this.request(path, options);
        }
      }
      this.clearTokens();
      window.location.href = '/login';
      throw new Error('Unauthorized');
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || err.message || 'Request failed');
    }

    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async refreshAccessToken() {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: this.refreshToken }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      this.setTokens(data.accessToken, data.refreshToken);
      return true;
    } catch {
      return false;
    }
  }

  get(path, params) {
    const url = params ? `${path}?${new URLSearchParams(params)}` : path;
    return this.request(url, { method: 'GET' });
  }

  post(path, body) {
    return this.request(path, { method: 'POST', body: JSON.stringify(body) });
  }

  put(path, body) {
    return this.request(path, { method: 'PUT', body: JSON.stringify(body) });
  }

  patch(path, body) {
    return this.request(path, { method: 'PATCH', body: JSON.stringify(body) });
  }

  delete(path) {
    return this.request(path, { method: 'DELETE' });
  }

  // Auth
  login(email, password) { return this.post('/auth/login', { email, password }); }
  register(username, email, password, displayName) { return this.post('/auth/register', { username, email, password, displayName }); }
  logout(refreshToken) { return this.post('/auth/logout', { refreshToken }); }
  getMe() { return this.get('/auth/me'); }
  updateProfile(data) { return this.put('/auth/profile', data); }

  // Messages
  getMessages(params) { return this.get('/messages', params); }
  getMessage(id) { return this.get(`/messages/${id}`); }
  sendMessage(data) { return this.post('/messages/send', data); }
  updateMessage(id, data) { return this.patch(`/messages/${id}`, data); }
  batchUpdateMessages(data) { return this.patch('/messages/batch/update', data); }
  deleteMessage(id) { return this.delete(`/messages/${id}`); }
  getThread(id) { return this.get(`/messages/${id}/thread`); }

  // Mailboxes
  getMailboxes() { return this.get('/mailboxes'); }
  createMailbox(name, parentId) { return this.post('/mailboxes', { name, parentId }); }
  deleteMailbox(id) { return this.delete(`/mailboxes/${id}`); }

  // Contacts
  getContacts(params) { return this.get('/contacts', params); }
  createContact(email, name) { return this.post('/contacts', { email, name }); }
  deleteContact(id) { return this.delete(`/contacts/${id}`); }

  // AI
  aiCompose(prompt, context, tone, length) { return this.post('/ai/compose', { prompt, context, tone, length }); }
  aiSummarize(subject, body) { return this.post('/ai/summarize', { subject, body }); }
  aiReply(subject, body, style) { return this.post('/ai/reply', { subject, body, style }); }
  aiSubject(body) { return this.post('/ai/subject', { body }); }
}

export const api = new ApiClient();
export default api;
