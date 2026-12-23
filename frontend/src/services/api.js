import axios from 'axios';

const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (isLocalHost ? 'http://localhost:8000' : '');

export function getWebSocketUrl(matchId = 'demo', since = 0) {
  const configuredWs = import.meta.env.VITE_WS_BASE_URL;
  const query = `?matchId=${encodeURIComponent(matchId)}&since=${Math.max(0, Number(since) || 0)}`;
  if (configuredWs) {
    return `${configuredWs.replace(/\/$/, '')}${query}`;
  }
  if (isLocalHost) {
    return `ws://localhost:8000/ws${query}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws${query}`;
}

export const TOKEN_STORAGE_KEY = 'krikbuzz_jwt_token';
export const USER_STORAGE_KEY = 'krikbuzz_user';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const url = error.config?.url || '';
      // Avoid clearing auth on an invalid login attempt itself
      if (!url.includes('/api/auth/login') && !url.includes('/api/auth/signup')) {
        window.dispatchEvent(new Event('krikbuzz:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
