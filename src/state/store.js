// Reactive centralized state store with localStorage persistence

import { DEFAULT_API_CONFIG, DEFAULT_SETTINGS, STORAGE_KEYS } from '../config.js';
import { readStorage, writeStorage } from '../utils/storage.js';
import { applyTelegramChrome, getTelegramUser, triggerHaptic } from '../utils/telegram.js';
import { repository } from '../data/repository.js';

const listeners = new Set();

const initialFavorites = readStorage(STORAGE_KEYS.FAVORITES, {
  teams: ['WSH', 'EDM', 'NYR'], // Вашингтон, Эдмонтон, Рейнджерс (официальные коды НХЛ)
  matches: []
});

const initialAlerts = readStorage(STORAGE_KEYS.ALERTS, {
  teams: ['WSH'],
  matches: []
});

const savedSettings = readStorage(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
const initialSettings = {
  ...DEFAULT_SETTINGS,
  ...savedSettings,
  notifications: {
    ...DEFAULT_SETTINGS.notifications,
    ...(savedSettings?.notifications || {})
  }
};

const savedApi = readStorage(STORAGE_KEYS.API_CONFIG, DEFAULT_API_CONFIG);
const initialApiConfig = {
  ...DEFAULT_API_CONFIG,
  ...savedApi,
  // Always ensure HTTP-served app points to its own live server if baseUrl empty
  baseUrl: savedApi?.baseUrl || DEFAULT_API_CONFIG.baseUrl
};

repository.configure(initialApiConfig);

export const state = {
  route: { name: 'home', params: {} },
  history: [],
  user: getTelegramUser(),
  favorites: initialFavorites,
  alerts: initialAlerts,
  settings: initialSettings,
  apiConfig: initialApiConfig,
  matchesFilter: {
    datePreset: 'today',
    customDate: '',
    status: 'all',
    teamId: 'all'
  },
  standingsFilter: {
    conference: 'east',
    season: '2026-2027'
  },
  newsFilter: {
    category: 'all'
  },
  toolsState: {
    tab: 'avg',
    compareA: 'EDM',
    compareB: 'FLA',
    h2hA: 'WSH',
    h2hB: 'PIT',
    playerType: 'skaters',
    playerSort: 'points',
    playerTeam: 'all',
    avgSort: 'gf'
  },
  liveCount: 0,
  liveMatches: [],
  lastSyncAt: '',
  streamConnected: false
};

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emit(reason = 'update') {
  listeners.forEach((fn) => fn(state, reason));
}

export function navigate(name, params = {}, { pushHistory = true } = {}) {
  const prev = state.route;
  if (pushHistory && (prev.name !== name || JSON.stringify(prev.params) !== JSON.stringify(params))) {
    const isRootTab = ['home', 'matches', 'news', 'tools', 'profile'].includes(name);
    if (isRootTab) {
      state.history = [];
    } else {
      state.history.push({ ...prev });
    }
  }
  state.route = { name, params };
  triggerHaptic('selection', state.settings.haptics);
  emit('route');
  window.scrollTo({ top: 0, behavior: 'instant' });
}

export function goBack() {
  if (state.history.length > 0) {
    const prev = state.history.pop();
    state.route = prev;
    triggerHaptic('light', state.settings.haptics);
    emit('route');
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }
  navigate('home', {}, { pushHistory: false });
}

export function toggleFavoriteTeam(teamId) {
  const id = String(teamId);
  const list = state.favorites.teams;
  const idx = list.indexOf(id);
  const added = idx === -1;
  if (added) list.push(id);
  else list.splice(idx, 1);
  writeStorage(STORAGE_KEYS.FAVORITES, state.favorites);
  triggerHaptic(added ? 'success' : 'light', state.settings.haptics);
  emit('favorites');
  return added;
}

export function toggleFavoriteMatch(matchId) {
  const id = String(matchId);
  const list = state.favorites.matches;
  const idx = list.indexOf(id);
  const added = idx === -1;
  if (added) list.push(id);
  else list.splice(idx, 1);
  writeStorage(STORAGE_KEYS.FAVORITES, state.favorites);
  triggerHaptic(added ? 'success' : 'light', state.settings.haptics);
  emit('favorites');
  return added;
}

export function toggleMatchAlert(matchId) {
  const id = String(matchId);
  const list = state.alerts.matches;
  const idx = list.indexOf(id);
  const added = idx === -1;
  if (added) list.push(id);
  else list.splice(idx, 1);
  writeStorage(STORAGE_KEYS.ALERTS, state.alerts);
  triggerHaptic('light', state.settings.haptics);
  emit('alerts');
  return added;
}

export function toggleTeamAlert(teamId) {
  const id = String(teamId);
  const list = state.alerts.teams;
  const idx = list.indexOf(id);
  const added = idx === -1;
  if (added) list.push(id);
  else list.splice(idx, 1);
  writeStorage(STORAGE_KEYS.ALERTS, state.alerts);
  triggerHaptic('light', state.settings.haptics);
  emit('alerts');
  return added;
}

export function updateSettings(patch) {
  state.settings = {
    ...state.settings,
    ...patch,
    notifications: {
      ...state.settings.notifications,
      ...(patch.notifications || {})
    }
  };
  writeStorage(STORAGE_KEYS.SETTINGS, state.settings);
  applyAppearance();
  emit('settings');
}

export function applyAppearance() {
  const theme = state.settings.theme || 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.setAttribute('data-compact', state.settings.compactMode ? 'true' : 'false');
  applyTelegramChrome(theme);
}

export function updateApiConfig(patch) {
  state.apiConfig = { ...state.apiConfig, ...patch };
  writeStorage(STORAGE_KEYS.API_CONFIG, state.apiConfig);
  repository.configure(state.apiConfig);
  emit('api');
}

export function isFavTeam(teamId) {
  return state.favorites.teams.includes(String(teamId));
}

export function isFavMatch(matchId) {
  return state.favorites.matches.includes(String(matchId));
}

export function hasMatchAlert(matchId) {
  return state.alerts.matches.includes(String(matchId));
}

export function hasTeamAlert(teamId) {
  return state.alerts.teams.includes(String(teamId));
}
