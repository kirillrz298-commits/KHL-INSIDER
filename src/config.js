// Runtime configuration & storage keys (NHL IQ)

export const APP_VERSION = window.KHL_IQ_CONFIG?.appVersion || '3.0.0-nhl';

export const STORAGE_KEYS = {
  STATE: 'nhl_iq_state_v1',
  SETTINGS: 'nhl_iq_settings_v1',
  FAVORITES: 'nhl_iq_favorites_v1',
  ALERTS: 'nhl_iq_alerts_v1',
  API_CONFIG: 'nhl_iq_api_config_v1'
};

const isHttpServed = /^https?:$/i.test(window.location.protocol);
const defaultBase = window.KHL_IQ_CONFIG?.apiBaseUrl || (isHttpServed ? window.location.origin : '');

export const DEFAULT_API_CONFIG = {
  mode: window.KHL_IQ_CONFIG?.forceDemo ? 'demo' : (defaultBase ? 'api' : 'demo'),
  baseUrl: defaultBase,
  apiKey: '',
  timeoutMs: 14000,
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
  { id: '2026-2027', label: '2026/27' }
];
