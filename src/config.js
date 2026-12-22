// Runtime configuration & storage keys

export const APP_VERSION = window.KHL_IQ_CONFIG?.appVersion || '2.0.0-live';

export const STORAGE_KEYS = {
  STATE: 'khl_iq_state_v2',
  SETTINGS: 'khl_iq_settings_v2',
  FAVORITES: 'khl_iq_favorites_v2',
  ALERTS: 'khl_iq_alerts_v2',
  API_CONFIG: 'khl_iq_api_config_v2'
};

const isHttpServed = /^https?:$/i.test(window.location.protocol);
const defaultBase = window.KHL_IQ_CONFIG?.apiBaseUrl || (isHttpServed ? window.location.origin : '');

export const DEFAULT_API_CONFIG = {
  mode: window.KHL_IQ_CONFIG?.forceDemo ? 'demo' : (defaultBase ? 'api' : 'demo'),
  baseUrl: defaultBase,
  apiKey: '',
  timeoutMs: 12000,
  simulateNetworkDelay: false
};

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  compactMode: false,
  haptics: true,
  autoRefresh: true,
  notifications: {
    matchStart: true,
    goals: true,
    favoriteTeams: true,
    newsDigest: false
  }
};

export const SEASONS = [
  { id: '2026-2027', label: '2026/27' },
  { id: '2025-2026', label: '2025/26' }
];
