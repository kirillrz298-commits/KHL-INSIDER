// Reusable Loading, Empty, Error, Demo Banner, and Real-Time Live Status Strip

import { icon } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';

export function renderDemoBanner(isDemo, { liveCount = 0, updatedAt = '' } = {}) {
  if (isDemo) {
    return `
      <div class="demo-banner" role="note">
        <span class="demo-banner__icon">${icon('info', 16)}</span>
        <div class="demo-banner__body">
          <strong>Демонстрационный режим.</strong>
          <span> Показаны тестовые данные. Переключитесь на реальный API в профиле.</span>
        </div>
        <button type="button" class="demo-banner__action" data-nav="profile">API</button>
      </div>
    `;
  }

  const timeTxt = updatedAt ? ` • обн. ${updatedAt} МСК` : '';
  if (liveCount > 0) {
    return `
      <div class="demo-banner" style="background:var(--live-soft);border-color:var(--live-border);" role="status">
        <span class="status-badge status-badge--live" style="padding:3px 7px;">LIVE ${liveCount}</span>
        <div class="demo-banner__body">
          <span>Автообновление счёта и времени в реальном времени${escapeHtml(timeTxt)}.</span>
        </div>
      </div>
    `;
  }

  return `
    <div class="demo-banner" style="background:var(--accent-soft);border-color:var(--accent-border);" role="status">
      <span class="demo-banner__icon" style="color:var(--accent);">${icon('activity', 15)}</span>
      <div class="demo-banner__body">
        <strong style="color:var(--accent);">Живые данные НХЛ.</strong>
        <span> NHL.com + ESPN • сейчас LIVE-матчей нет${escapeHtml(timeTxt)}.</span>
      </div>
    </div>
  `;
}

export function renderSkeletonCards(count = 3, height = 104) {
  return `
    <div class="skeleton-stack">
      ${Array.from({ length: count }, () => `<div class="skeleton" style="height:${height}px;width:100%;"></div>`).join('')}
    </div>
  `;
}

export function renderEmptyState({ iconName = 'calendar', title = 'Ничего не найдено', text = 'Попробуйте изменить параметры фильтра.', actionLabel = '', actionAttr = '' }) {
  return `
    <div class="state-box">
      <div class="state-box__icon">${icon(iconName, 22)}</div>
      <div class="state-box__title">${escapeHtml(title)}</div>
      <p class="state-box__text">${escapeHtml(text)}</p>
      ${actionLabel ? `<button type="button" class="btn btn--secondary btn--sm" ${actionAttr}>${escapeHtml(actionLabel)}</button>` : ''}
    </div>
  `;
}

export function renderErrorState(message = 'Не удалось загрузить данные.', retryAction = 'retry-page') {
  return `
    <div class="state-box">
      <div class="state-box__icon state-box__icon--error">${icon('alert', 22)}</div>
      <div class="state-box__title">Ошибка загрузки</div>
      <p class="state-box__text">${escapeHtml(message)}</p>
      <button type="button" class="btn btn--primary btn--sm" data-action="${retryAction}">
        ${icon('refresh', 14)} Повторить
      </button>
    </div>
  `;
}
