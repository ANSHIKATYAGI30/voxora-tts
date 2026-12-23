const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    const message = data?.error || `Request failed with status ${response.status}.`;
    const err = new Error(message);
    err.status = response.status;
    err.code = data?.code || 'request_failed';
    throw err;
  }

  return data;
}

export const voxoraApi = {
  getHealth() {
    return request('/api/health');
  },

  getLanguages() {
    return request('/api/languages');
  },

  getVoices(language = '') {
    const query = language ? `?language=${encodeURIComponent(language)}` : '';
    return request(`/api/voices${query}`);
  },

  generateSpeech({ text, language, voice, speed, pitch }) {
    return request('/api/tts', {
      method: 'POST',
      body: JSON.stringify({ text, language, voice, speed, pitch }),
    });
  },

  getHistory(limit = 100) {
    return request(`/api/history?limit=${encodeURIComponent(String(limit))}`);
  },

  deleteHistoryItem(id) {
    return request(`/api/history/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getAudioUrl(entryOrId) {
    const id = typeof entryOrId === 'string' ? entryOrId : entryOrId?.id;
    return `${API_BASE}/api/audio/${encodeURIComponent(id)}`;
  },

  getDownloadUrl(entryOrId) {
    const id = typeof entryOrId === 'string' ? entryOrId : entryOrId?.id;
    return `${API_BASE}/api/audio/${encodeURIComponent(id)}?download=1`;
  },
};
