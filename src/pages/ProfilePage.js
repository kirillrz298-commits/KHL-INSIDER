// Страница профиля пользователя, настроек, темы и источника реальных данных КХЛ

import { APP_VERSION } from '../config.js';
import { getTeam } from '../data/teams.js';
import { repository } from '../data/repository.js';
import { teamCrest } from '../utils/crest.js';
import { icon } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';
import { showToast } from '../components/Toast.js';
import { state, updateApiConfig, updateSettings, toggleFavoriteMatch } from '../state/store.js';

export function renderProfilePage(container) {
  const user = state.user;
  const s = state.settings;
  const n = s.notifications;
  const api = state.apiConfig;
  const isDemo = repository.isDemo();

  const favTeams = state.favorites.teams.map((id) => getTeam(id)).filter(Boolean);
  const favMatchIds = state.favorites.matches.map(String);

  const avatarInner = user.photoUrl
    ? `<img src="${escapeHtml(user.photoUrl)}" alt="${escapeHtml(user.name)}" />`
    : escapeHtml(user.initials);

  const switchBtn = (id, isOn, label) =>
    `<button type="button" class="switch ${isOn ? 'is-on' : ''}" data-switch="${id}" role="switch" aria-checked="${isOn}" aria-label="${label}"></button>`;

  container.innerHTML = `
    <div class="page-enter stack-md">
      <div class="profile-hero">
        <div class="profile-avatar">${avatarInner}</div>
        <div style="min-width:0;flex:1;">
          <div class="profile-name truncate">${escapeHtml(user.name)}</div>
          <div class="profile-handle">${escapeHtml(user.username)}</div>
          <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">
            <span class="tag tag--accent">${user.isTelegram ? 'Telegram Mini App' : 'Веб-версия'}</span>
            <span class="tag ${isDemo ? '' : 'tag--info'}">${isDemo ? 'Демо-режим' : 'Онлайн API НХЛ'}</span>
          </div>
        </div>
      </div>

      <div class="profile-kpis" style="margin-top:0;">
        <div class="kpi-tile"><div class="kpi-tile__val">${favTeams.length}</div><div class="kpi-tile__lbl">Клубов</div></div>
        <div class="kpi-tile"><div class="kpi-tile__val">${favMatchIds.length}</div><div class="kpi-tile__lbl">Матчей</div></div>
        <div class="kpi-tile"><div class="kpi-tile__val">${state.liveCount}</div><div class="kpi-tile__lbl">LIVE сейчас</div></div>
      </div>

      <!-- Избранные команды -->
      <section>
        <div class="section-header" style="margin-bottom:8px;">
          <h2 class="section-title" style="font-size:15px;">${icon('star', 16)} Избранные команды</h2>
          <button type="button" class="section-link" data-action="open-fav-picker">Изменить</button>
        </div>
        <div class="card">
          ${favTeams.length ? `
            <div class="favorites-rail hide-scrollbar">
              ${favTeams.map((t) => `
                <button type="button" class="fav-team-chip" data-open-team="${t.id}">
                  ${teamCrest(t, 32)}
                  <span class="fav-team-chip__name">${t.name}</span>
                  <span class="fav-team-chip__sub">${t.city || ''}</span>
                </button>
              `).join('')}
            </div>
          ` : `<p style="font-size:12.5px;color:var(--text-secondary);">Пока нет избранных клубов. Нажмите «Изменить», чтобы добавить.</p>`}
        </div>
      </section>

      <!-- Избранные матчи -->
      ${favMatchIds.length ? `
        <section>
          <h2 class="section-title" style="font-size:15px;margin-bottom:8px;">${icon('calendar', 16)} Избранные матчи (${favMatchIds.length})</h2>
          <div class="stack-sm">
            ${favMatchIds.map((mid) => `
              <div class="fav-match-mini">
                <div class="fav-match-mini__left" data-open-match="${mid}" role="button" tabindex="0">
                  <div class="fav-match-mini__teams">Матч #${escapeHtml(mid)}</div>
                  <div class="fav-match-mini__meta">Нажмите для открытия живой статистики</div>
                </div>
                <button type="button" class="mini-action" data-remove-fav-match="${mid}" aria-label="Убрать из избранного">${icon('trash', 13)}</button>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <!-- Настройки уведомлений -->
      <section>
        <h2 class="section-title" style="font-size:15px;margin-bottom:8px;">${icon('bell', 16)} Уведомления</h2>
        <div class="settings-group">
          <div class="settings-row">
            <div class="settings-row__info">
              <span class="settings-row__icon">${icon('clock', 16)}</span>
              <div><div class="settings-row__title">Начало матчей</div><div class="settings-row__desc">За 15 минут до вбрасывания</div></div>
            </div>
            ${switchBtn('notif.matchStart', n.matchStart, 'Начало матчей')}
          </div>
          <div class="settings-row">
            <div class="settings-row__info">
              <span class="settings-row__icon">${icon('flame', 16)}</span>
              <div><div class="settings-row__title">Заброшенные шайбы</div><div class="settings-row__desc">Оповещения по избранным играм</div></div>
            </div>
            ${switchBtn('notif.goals', n.goals, 'Заброшенные шайбы')}
          </div>
          <div class="settings-row">
            <div class="settings-row__info">
              <span class="settings-row__icon">${icon('shield', 16)}</span>
              <div><div class="settings-row__title">Новости избранных клубов</div><div class="settings-row__desc">Трансферы, травмы и составы</div></div>
            </div>
            ${switchBtn('notif.favoriteTeams', n.favoriteTeams, 'Новости клубов')}
          </div>
          <div class="settings-row">
            <div class="settings-row__info">
              <span class="settings-row__icon">${icon('newspaper', 16)}</span>
              <div><div class="settings-row__title">Вечерний дайджест НХЛ</div><div class="settings-row__desc">Главные итоги игрового дня</div></div>
            </div>
            ${switchBtn('notif.newsDigest', n.newsDigest, 'Вечерний дайджест')}
          </div>
        </div>
      </section>

      <!-- Настройки приложения и тема -->
      <section>
        <h2 class="section-title" style="font-size:15px;margin-bottom:8px;">${icon('sliders', 16)} Настройки приложения</h2>
        <div class="settings-group">
          <div class="settings-row">
            <div class="settings-row__info">
              <span class="settings-row__icon">${icon(s.theme === 'dark' ? 'moon' : 'sun', 16)}</span>
              <div><div class="settings-row__title">Тема оформления</div><div class="settings-row__desc">${s.theme === 'dark' ? 'Тёмная Premium Hockey' : 'Светлая Ice'}</div></div>
            </div>
            <button type="button" class="btn btn--secondary btn--sm" id="toggle-theme-btn">
              ${s.theme === 'dark' ? 'Светлая' : 'Тёмная'}
            </button>
          </div>
          <div class="settings-row">
            <div class="settings-row__info">
              <span class="settings-row__icon">${icon('smartphone', 16)}</span>
              <div><div class="settings-row__title">Тактильный отклик (Haptics)</div><div class="settings-row__desc">Вибрация Telegram при нажатиях</div></div>
            </div>
            ${switchBtn('haptics', s.haptics, 'Тактильный отклик')}
          </div>
          <div class="settings-row">
            <div class="settings-row__info">
              <span class="settings-row__icon">${icon('activity', 16)}</span>
              <div><div class="settings-row__title">Компактный режим</div><div class="settings-row__desc">Более плотные карточки матчей</div></div>
            </div>
            ${switchBtn('compactMode', s.compactMode, 'Компактный режим')}
          </div>
          <div class="settings-row">
            <div class="settings-row__info">
              <span class="settings-row__icon">${icon('refresh', 16)}</span>
              <div><div class="settings-row__title">Автообновление LIVE</div><div class="settings-row__desc">SSE-поток • обновлять счёт и время онлайн</div></div>
            </div>
            ${switchBtn('autoRefresh', s.autoRefresh, 'Автообновление')}
          </div>
        </div>
      </section>

      <!-- Источник данных -->
      <section>
        <h2 class="section-title" style="font-size:15px;margin-bottom:8px;">${icon('database', 16)} Источник данных</h2>
        <div class="card stack-sm">
          <div class="segmented">
            <button type="button" class="segmented__btn ${api.mode === 'api' ? 'is-active' : ''}" data-api-mode="api">Реальный API НХЛ</button>
            <button type="button" class="segmented__btn ${api.mode === 'demo' ? 'is-active' : ''}" data-api-mode="demo">Демо-режим</button>
          </div>

          <p style="font-size:11.5px;color:var(--text-secondary);line-height:1.4;">
            Приложение собирает живые данные напрямую из <b>NHL.com API</b>, <b>ESPN</b>, <b>CBS Sports</b>, <b>Sportsnet</b>, <b>Championat</b> и <b>Sports.ru</b>.
            ${state.streamConnected ? ' 🟢 SSE-поток подключён.' : ''}
            ${state.lastSyncAt ? ` Последняя синхр.: <b>${state.lastSyncAt} МСК</b>.` : ''}
          </p>

          <label style="font-size:11.5px;font-weight:600;color:var(--text-secondary);">URL сервера API</label>
          <input id="api-url-input" class="input-field" type="url" placeholder="https://khl-insider.onrender.com" value="${escapeHtml(api.baseUrl || '')}" />

          <div class="grid-2" style="margin-top:4px;">
            <button type="button" class="btn btn--primary btn--sm" id="api-save-btn">Сохранить</button>
            <button type="button" class="btn btn--secondary btn--sm" id="api-test-btn">Проверить API</button>
          </div>
        </div>
      </section>

      <div class="card" style="text-align:center;color:var(--text-muted);font-size:11.5px;">
        <b style="color:var(--text-primary);font-family:var(--font-display);">NHL <span style="color:var(--accent);">IQ</span></b> • версия ${APP_VERSION}
        <div style="margin-top:4px;">Telegram Bot & Mini App • NHL.com • ESPN • CBS • Sportsnet • Championat • Sports.ru</div>
      </div>
    </div>
  `;

  container.querySelector('#toggle-theme-btn')?.addEventListener('click', () => {
    const next = s.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ theme: next });
    showToast(`Включена ${next === 'dark' ? 'тёмная' : 'светлая'} тема`, 'success');
    renderProfilePage(container);
  });

  container.querySelectorAll('[data-switch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.switch;
      if (key.startsWith('notif.')) {
        const sub = key.split('.')[1];
        updateSettings({ notifications: { [sub]: !state.settings.notifications[sub] } });
      } else {
        updateSettings({ [key]: !state.settings[key] });
      }
      renderProfilePage(container);
    });
  });

  container.querySelectorAll('[data-remove-fav-match]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleFavoriteMatch(btn.dataset.removeFavMatch);
      showToast('Матч удалён из избранного', 'warn');
      renderProfilePage(container);
    });
  });

  container.querySelectorAll('[data-api-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.apiMode;
      const baseUrl = container.querySelector('#api-url-input')?.value.trim() || window.location.origin;
      updateApiConfig({ mode, baseUrl });
      showToast(mode === 'demo' ? 'Включён демо-режим' : 'Включён реальный API НХЛ', 'success');
      renderProfilePage(container);
    });
  });

  container.querySelector('#api-save-btn')?.addEventListener('click', () => {
    const baseUrl = container.querySelector('#api-url-input')?.value.trim() || '';
    updateApiConfig({ baseUrl });
    showToast('Адрес сервера API сохранён', 'success');
    renderProfilePage(container);
  });

  container.querySelector('#api-test-btn')?.addEventListener('click', async () => {
    const baseUrl = container.querySelector('#api-url-input')?.value.trim() || '';
    if (!baseUrl) {
      showToast('Укажите URL сервера API', 'warn');
      return;
    }
    try {
      const res = await repository.testConnection(baseUrl, '');
      showToast(`OK! Сезон ${res.season || ''}, LIVE: ${res.liveCount ?? 0}`, 'success', 3200);
    } catch (err) {
      showToast(err.message || 'Ошибка подключения к API', 'error', 3600);
    }
  });
}
