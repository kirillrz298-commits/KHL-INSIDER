// Top app header with KHL IQ logo, real-time LIVE status pill, search & avatar

import { icon, brandLogoSvg } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';
import { repository } from '../data/repository.js';

const SUBPAGE_TITLES = {
  match: 'Статистика матча',
  standings: 'Турнирная таблица',
  newsDetail: 'Новость',
  team: 'Профиль клуба'
};

export function renderHeader(state) {
  const isSubpage = Boolean(SUBPAGE_TITLES[state.route.name]);
  const isDemo = repository.isDemo();

  const leftHtml = isSubpage
    ? `
      <button type="button" class="header-back-btn" data-action="go-back" aria-label="Назад">
        ${icon('chevronLeft', 20)}
      </button>
      <div class="header-page-title">${SUBPAGE_TITLES[state.route.name]}</div>
    `
    : `
      <button type="button" class="brand-mark" data-nav="home" aria-label="NHL IQ — На главную">
        <span class="brand-icon">${brandLogoSvg(20)}</span>
        <span class="brand-title">NHL<span>IQ</span></span>
      </button>
    `;

  let modePill;
  if (isDemo) {
    modePill = `<button type="button" class="demo-pill" data-nav="profile" title="Включён демонстрационный режим"><span class="pill-dot"></span>ДЕМО</button>`;
  } else if (state.liveCount > 0) {
    modePill = `<button type="button" class="status-badge status-badge--live" data-nav="matches" title="Идут реальные матчи НХЛ">LIVE ${state.liveCount}</button>`;
  } else {
    modePill = `<button type="button" class="api-pill" data-nav="profile" title="Реальные данные НХЛ • сейчас LIVE-матчей нет"><span class="pill-dot"></span>ОНЛАЙН</button>`;
  }

  const avatarInner = state.user.photoUrl
    ? `<img src="${escapeHtml(state.user.photoUrl)}" alt="${escapeHtml(state.user.name)}" />`
    : escapeHtml(state.user.initials);

  return `
    <div class="header-left">${leftHtml}</div>
    <div class="header-actions">
      ${modePill}
      <button type="button" class="icon-btn" data-action="open-search" aria-label="Поиск матчей, команд и новостей">
        ${icon('search', 17)}
      </button>
      <button type="button" class="avatar-btn" data-nav="profile" aria-label="Профиль">
        ${avatarInner}
      </button>
    </div>
  `;
}
