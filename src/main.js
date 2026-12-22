// Main KHL IQ bootstrap, router, SSE real-time stream & delegated events

import { initTelegramApp, setTelegramBackButton } from './utils/telegram.js';
import {
  state,
  subscribe,
  navigate,
  goBack,
  applyAppearance,
  toggleFavoriteMatch,
  toggleFavoriteTeam,
  toggleMatchAlert,
  toggleTeamAlert
} from './state/store.js';
import { repository } from './data/repository.js';
import { renderHeader } from './components/Header.js';
import { renderBottomNav } from './components/BottomNav.js';
import { openFavoriteTeamsPicker, openSearchModal } from './components/SearchModal.js';
import { showToast } from './components/Toast.js';

import { renderHomePage } from './pages/HomePage.js';
import { renderMatchesPage } from './pages/MatchesPage.js';
import { renderMatchDetailPage } from './pages/MatchDetailPage.js';
import { renderStandingsPage } from './pages/StandingsPage.js';
import { renderNewsPage } from './pages/NewsPage.js';
import { renderNewsDetailPage } from './pages/NewsDetailPage.js';
import { renderToolsPage } from './pages/ToolsPage.js';
import { renderTeamDetailPage } from './pages/TeamDetailPage.js';
import { renderProfilePage } from './pages/ProfilePage.js';

const headerEl = document.getElementById('app-header');
const mainEl = document.getElementById('app-main');
const navEl = document.getElementById('app-nav');

const SUBPAGES = new Set(['match', 'standings', 'newsDetail', 'team']);
let liveEventSource = null;
let fallbackTimer = null;

function renderChrome() {
  headerEl.innerHTML = renderHeader(state);
  navEl.innerHTML = renderBottomNav(state);
  setTelegramBackButton(SUBPAGES.has(state.route.name), () => goBack());
}

async function renderCurrentRoute(opts = {}) {
  renderChrome();
  const { name, params } = state.route;

  switch (name) {
    case 'home':
      await renderHomePage(mainEl, params, opts);
      break;
    case 'matches':
      await renderMatchesPage(mainEl, params, opts);
      break;
    case 'match':
      await renderMatchDetailPage(mainEl, params, opts);
      break;
    case 'standings':
      await renderStandingsPage(mainEl, params);
      break;
    case 'news':
      await renderNewsPage(mainEl, params);
      break;
    case 'newsDetail':
      await renderNewsDetailPage(mainEl, params);
      break;
    case 'tools':
      await renderToolsPage(mainEl, params);
      break;
    case 'team':
      await renderTeamDetailPage(mainEl, params);
      break;
    case 'profile':
      renderProfilePage(mainEl, params);
      break;
    default:
      await renderHomePage(mainEl, params, opts);
  }
}

function handleLivePayload(payload) {
  if (!payload) return;
  const prevCount = state.liveCount;
  const prevSig = JSON.stringify(state.liveMatches.map((m) => [m.id, m.homeScore, m.awayScore, m.period]));
  const nextList = payload.live || [];
  const nextSig = JSON.stringify(nextList.map((m) => [m.id, m.homeScore, m.awayScore, m.period]));

  state.liveMatches = nextList;
  state.liveCount = Number(payload.liveCount || nextList.length || 0);
  state.lastSyncAt = payload.updatedAt || new Date().toLocaleTimeString('ru-RU');
  renderChrome();

  const changed = prevCount !== state.liveCount || prevSig !== nextSig;
  if (state.settings.autoRefresh && changed && ['home', 'matches', 'match'].includes(state.route.name)) {
    renderCurrentRoute({ silent: true });
  }
}

function connectLiveStream() {
  if (liveEventSource) {
    liveEventSource.close();
    liveEventSource = null;
  }
  if (fallbackTimer) {
    clearInterval(fallbackTimer);
    fallbackTimer = null;
  }
  if (repository.isDemo() || !state.apiConfig.baseUrl) return;

  const base = state.apiConfig.baseUrl.replace(/\/+$/, '');
  try {
    liveEventSource = new EventSource(`${base}/api/stream`);
    liveEventSource.onopen = () => {
      state.streamConnected = true;
    };
    liveEventSource.onmessage = (evt) => {
      try {
        handleLivePayload(JSON.parse(evt.data));
      } catch {
        // ignore malformed ping
      }
    };
    liveEventSource.onerror = () => {
      state.streamConnected = false;
    };
  } catch {
    // Fallback to periodic polling
  }

  // Backup polling for active match detail pages (updates shots/goals/events/clock!)
  fallbackTimer = setInterval(async () => {
    if (!state.settings.autoRefresh || repository.isDemo()) return;
    if (state.route.name === 'match' && state.liveCount > 0) {
      renderCurrentRoute({ silent: true });
    } else if (!state.streamConnected) {
      try {
        const { data } = await repository.getLive();
        handleLivePayload(data);
      } catch {
        // ignore transient errors
      }
    }
  }, 15000);
}

// Global delegated click handling
document.addEventListener('click', (e) => {
  const favMatchBtn = e.target.closest('[data-toggle-fav-match]');
  if (favMatchBtn) {
    e.stopPropagation();
    const added = toggleFavoriteMatch(favMatchBtn.dataset.toggleFavMatch);
    favMatchBtn.classList.toggle('is-active', added);
    const svg = favMatchBtn.querySelector('svg');
    if (svg) svg.setAttribute('fill', added ? 'currentColor' : 'none');
    showToast(added ? 'Матч добавлен в избранное' : 'Матч удалён из избранного', added ? 'success' : 'warn');
    return;
  }

  const alertMatchBtn = e.target.closest('[data-toggle-alert-match]');
  if (alertMatchBtn) {
    e.stopPropagation();
    const added = toggleMatchAlert(alertMatchBtn.dataset.toggleAlertMatch);
    alertMatchBtn.classList.toggle('is-alert', added);
    showToast(added ? 'Уведомление о начале включено' : 'Уведомление отключено', added ? 'success' : 'warn');
    return;
  }

  const favTeamBtn = e.target.closest('[data-toggle-fav-team]');
  if (favTeamBtn) {
    e.stopPropagation();
    const added = toggleFavoriteTeam(favTeamBtn.dataset.toggleFavTeam);
    showToast(added ? 'Клуб добавлен в избранное' : 'Клуб удалён из избранного', added ? 'success' : 'warn');
    return;
  }

  const alertTeamBtn = e.target.closest('[data-toggle-alert-team]');
  if (alertTeamBtn) {
    e.stopPropagation();
    const added = toggleTeamAlert(alertTeamBtn.dataset.toggleAlertTeam);
    showToast(added ? 'Уведомления о клубе включены' : 'Уведомления отключены', added ? 'success' : 'warn');
    return;
  }

  const actionEl = e.target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.dataset.action;
    if (action === 'go-back') { goBack(); return; }
    if (action === 'open-search') { openSearchModal(); return; }
    if (action === 'retry-page') { renderCurrentRoute(); return; }
    if (action === 'open-fav-picker') {
      openFavoriteTeamsPicker([...state.favorites.teams], (teamId) => {
        const added = toggleFavoriteTeam(teamId);
        showToast(added ? 'Клуб добавлен в избранное' : 'Клуб удалён из избранного', added ? 'success' : 'warn');
        if (state.route.name === 'home' || state.route.name === 'profile') renderCurrentRoute();
        return added;
      });
      return;
    }
  }

  const navElTarget = e.target.closest('[data-nav]');
  if (navElTarget) {
    navigate(navElTarget.dataset.nav);
    return;
  }

  const matchEl = e.target.closest('[data-open-match]');
  if (matchEl) {
    navigate('match', { id: matchEl.dataset.openMatch });
    return;
  }

  const newsEl = e.target.closest('[data-open-news]');
  if (newsEl) {
    navigate('newsDetail', { id: newsEl.dataset.openNews });
    return;
  }

  const teamEl = e.target.closest('[data-open-team]');
  if (teamEl) {
    navigate('team', { id: teamEl.dataset.openTeam });
    return;
  }
});

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openSearchModal();
    return;
  }
  if (e.key === 'Enter' && e.target.getAttribute?.('role') === 'button') {
    e.target.click();
  }
});

subscribe((_, reason) => {
  if (reason === 'route') renderCurrentRoute();
  else if (reason === 'api') {
    connectLiveStream();
    renderChrome();
  } else if (reason === 'settings' || reason === 'favorites' || reason === 'alerts') {
    renderChrome();
  }
});

// Bootstrap live teams + SSE real-time stream + initial route
async function boot() {
  applyAppearance();
  initTelegramApp(state.settings.theme);
  await repository.loadTeams();
  await renderCurrentRoute();
  connectLiveStream();
}

boot();
