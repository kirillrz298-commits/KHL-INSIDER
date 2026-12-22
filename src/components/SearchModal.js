// Global interactive Search Modal powered by REAL KHL data repository

import { icon } from '../utils/icons.js';
import { teamCrest } from '../utils/crest.js';
import { escapeHtml, formatRuDate, statusLabel } from '../utils/format.js';
import { repository } from '../data/repository.js';
import { TEAMS, getTeam } from '../data/teams.js';
import { navigate } from '../state/store.js';

export async function openSearchModal(initialQuery = '') {
  const root = document.getElementById('modal-root');
  if (!root) return;
  document.body.classList.add('modal-open');

  const close = () => {
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
  };

  root.innerHTML = `
    <div class="modal-backdrop" id="search-backdrop">
      <div class="modal-sheet modal-sheet--full" role="dialog" aria-modal="true" aria-label="Поиск в NHL IQ">
        <div class="modal-handle"></div>
        <div class="modal-header">
          <div class="modal-title">Поиск по НХЛ</div>
          <button type="button" class="icon-btn" id="search-close" aria-label="Закрыть">${icon('x', 18)}</button>
        </div>
        <div class="search-input-wrap">
          ${icon('search', 18)}
          <input type="search" id="search-input" placeholder="Команда, матч, игрок или новость..." value="${escapeHtml(initialQuery)}" autocomplete="off" />
        </div>
        <div class="modal-body" id="search-results">
          <p style="font-size:12.5px;color:var(--text-muted);text-align:center;padding:18px;">Загрузка актуального индекса НХЛ...</p>
        </div>
      </div>
    </div>
  `;

  const input = root.querySelector('#search-input');
  const resultsEl = root.querySelector('#search-results');

  let indexData = { teams: TEAMS, matches: [], players: { skaters: [], goalies: [] }, news: [] };

  const renderResults = (raw) => {
    const q = raw.trim().toLowerCase();
    if (!q) {
      const quickTeams = (indexData.teams || TEAMS).slice(0, 8);
      resultsEl.innerHTML = `
        <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Клубы НХЛ</div>
        <div class="grid-2">
          ${quickTeams.map((t) => `
            <button type="button" class="card card--interactive" style="padding:10px;display:flex;align-items:center;gap:9px;text-align:left;" data-s-team="${t.id}">
              ${teamCrest(t, 28)}
              <div style="min-width:0;">
                <div style="font-size:12.5px;font-weight:700;" class="truncate">${t.name}</div>
                <div style="font-size:10.5px;color:var(--text-muted);" class="truncate">${t.city || ''}</div>
              </div>
            </button>
          `).join('')}
        </div>
        <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-top:6px;">Быстрые переходы</div>
        <div class="stack-sm">
          <button type="button" class="settings-row card" data-s-nav="standings">
            <span class="settings-row__title">Турнирная таблица (Запад / Восток)</span>
            ${icon('chevronRight', 16)}
          </button>
          <button type="button" class="settings-row card" data-s-nav="tools">
            <span class="settings-row__title">Лидеры сезона и сравнение команд</span>
            ${icon('chevronRight', 16)}
          </button>
        </div>
      `;
      return;
    }

    const teams = (indexData.teams || TEAMS).filter((t) =>
      (t.name || '').toLowerCase().includes(q) ||
      (t.fullName || '').toLowerCase().includes(q) ||
      (t.city || '').toLowerCase().includes(q)
    );

    const matches = (indexData.matches || []).filter((m) => {
      const h = m.homeTeam || getTeam(m.homeId);
      const a = m.awayTeam || getTeam(m.awayId);
      return (h?.name || '').toLowerCase().includes(q) || (a?.name || '').toLowerCase().includes(q);
    });

    const players = [...(indexData.players?.skaters || []), ...(indexData.players?.goalies || [])].filter((p) =>
      (p.name || '').toLowerCase().includes(q) || (p.teamName || '').toLowerCase().includes(q)
    ).slice(0, 8);

    const news = (indexData.news || []).filter((n) =>
      (n.title || '').toLowerCase().includes(q) || (n.categoryLabel || '').toLowerCase().includes(q)
    );

    if (!teams.length && !matches.length && !players.length && !news.length) {
      resultsEl.innerHTML = `
        <div class="state-box">
          <div class="state-box__icon">${icon('search', 20)}</div>
          <div class="state-box__title">Ничего не найдено</div>
          <p class="state-box__text">По запросу «${escapeHtml(raw)}» совпадений нет.</p>
        </div>
      `;
      return;
    }

    let html = '';
    if (teams.length) {
      html += `<div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Команды (${teams.length})</div>`;
      html += `<div class="stack-sm">${teams.map((t) => `
        <button type="button" class="card card--interactive" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;" data-s-team="${t.id}">
          <span style="display:flex;align-items:center;gap:10px;">
            ${teamCrest(t, 28)}
            <span style="text-align:left;">
              <b style="display:block;font-size:13px;">${t.name}</b>
              <small style="color:var(--text-muted);font-size:11px;">${t.conferenceLabel || ''} ${t.city ? `• ${t.city}` : ''}</small>
            </span>
          </span>
          ${icon('chevronRight', 16)}
        </button>
      `).join('')}</div>`;
    }

    if (matches.length) {
      html += `<div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-top:6px;">Матчи (${matches.length})</div>`;
      html += `<div class="stack-sm">${matches.slice(0, 8).map((m) => {
        const h = m.homeTeam || getTeam(m.homeId);
        const a = m.awayTeam || getTeam(m.awayId);
        const score = m.status === 'scheduled' ? m.time : `${m.homeScore}:${m.awayScore}`;
        return `
          <button type="button" class="card card--interactive" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;" data-s-match="${m.id}">
            <span style="text-align:left;min-width:0;">
              <b style="display:block;font-size:13px;" class="truncate">${h?.name || ''} — ${a?.name || ''}</b>
              <small style="color:var(--text-muted);font-size:11px;">${formatRuDate(m.date)} • ${statusLabel(m.status)}</small>
            </span>
            <span class="tag ${m.status === 'live' ? 'tag--live' : 'tag--accent'} tabular">${score}</span>
          </button>
        `;
      }).join('')}</div>`;
    }

    if (players.length) {
      html += `<div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-top:6px;">Игроки</div>`;
      html += `<div class="stack-sm">${players.map((p) => `
        <button type="button" class="card card--interactive" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;" data-s-players="${p.teamId}">
          <span style="text-align:left;">
            <b style="display:block;font-size:13px;">${escapeHtml(p.name)}</b>
            <small style="color:var(--text-muted);font-size:11px;">${p.teamName || ''} • ${p.pos}</small>
          </span>
          <span class="tag">${p.pos === 'ВРТ' ? `${p.svPct}%` : `${p.points} очк.`}</span>
        </button>
      `).join('')}</div>`;
    }

    if (news.length) {
      html += `<div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-top:6px;">Новости (${news.length})</div>`;
      html += `<div class="stack-sm">${news.map((n) => `
        <button type="button" class="card card--interactive" style="padding:10px 12px;text-align:left;" data-s-news="${n.id}">
          <b style="display:block;font-size:12.5px;line-height:1.3;">${escapeHtml(n.title)}</b>
          <small style="color:var(--text-muted);font-size:11px;">${n.categoryLabel}</small>
        </button>
      `).join('')}</div>`;
    }

    resultsEl.innerHTML = html;
  };

  root.querySelector('#search-close').addEventListener('click', close);
  root.querySelector('#search-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'search-backdrop') close();
  });
  input.addEventListener('input', (e) => renderResults(e.target.value));
  resultsEl.addEventListener('click', (e) => {
    const teamBtn = e.target.closest('[data-s-team]');
    const matchBtn = e.target.closest('[data-s-match]');
    const newsBtn = e.target.closest('[data-s-news]');
    const navBtn = e.target.closest('[data-s-nav]');
    const plBtn = e.target.closest('[data-s-players]');
    if (teamBtn) { close(); navigate('team', { id: teamBtn.dataset.sTeam }); }
    else if (matchBtn) { close(); navigate('match', { id: matchBtn.dataset.sMatch }); }
    else if (newsBtn) { close(); navigate('newsDetail', { id: newsBtn.dataset.sNews }); }
    else if (navBtn) { close(); navigate(navBtn.dataset.sNav); }
    else if (plBtn) { close(); navigate('tools', { tab: 'players', teamId: plBtn.dataset.sPlayers }); }
  });

  setTimeout(() => input?.focus(), 60);

  try {
    const { data } = await repository.getSearchIndex();
    indexData = data;
  } catch {
    // Keep teams only
  }
  renderResults(input.value || initialQuery);
}

export function openFavoriteTeamsPicker(currentFavIds, onToggle) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  document.body.classList.add('modal-open');

  const close = () => {
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
  };

  const normFavs = currentFavIds.map(String);

  const renderList = (filter = '') => {
    const q = filter.trim().toLowerCase();
    const list = TEAMS.filter((t) => !q || (t.name || '').toLowerCase().includes(q) || (t.city || '').toLowerCase().includes(q));
    return list.map((t) => {
      const selected = normFavs.includes(String(t.id));
      return `
        <button type="button" class="settings-row" style="width:100%;text-align:left;background:${selected ? 'var(--accent-soft)' : 'transparent'};" data-pick-team="${t.id}">
          <span class="settings-row__info">
            ${teamCrest(t, 30)}
            <span>
              <b class="settings-row__title" style="display:block;">${t.name}</b>
              <small class="settings-row__desc">${t.conferenceLabel || ''} ${t.city ? `• ${t.city}` : ''}</small>
            </span>
          </span>
          <span class="mini-action ${selected ? 'is-active' : ''}">${icon('star', 14, { fill: selected ? 'currentColor' : 'none' })}</span>
        </button>
      `;
    }).join('');
  };

  root.innerHTML = `
    <div class="modal-backdrop" id="fav-backdrop">
      <div class="modal-sheet modal-sheet--full" role="dialog" aria-modal="true" aria-label="Избранные команды">
        <div class="modal-handle"></div>
        <div class="modal-header">
          <div class="modal-title">Избранные команды НХЛ</div>
          <button type="button" class="icon-btn" id="fav-close" aria-label="Закрыть">${icon('x', 18)}</button>
        </div>
        <div class="search-input-wrap">
          ${icon('search', 16)}
          <input type="search" id="fav-search" placeholder="Найти клуб..." />
        </div>
        <div class="modal-body settings-group" id="fav-list" style="padding:0;">${renderList()}</div>
      </div>
    </div>
  `;

  const listEl = root.querySelector('#fav-list');
  const searchEl = root.querySelector('#fav-search');

  searchEl.addEventListener('input', (e) => { listEl.innerHTML = renderList(e.target.value); });
  root.querySelector('#fav-close').addEventListener('click', close);
  root.querySelector('#fav-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'fav-backdrop') close();
  });

  listEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-team]');
    if (!btn) return;
    const teamId = String(btn.dataset.pickTeam);
    const added = onToggle(teamId);
    if (added) {
      if (!normFavs.includes(teamId)) normFavs.push(teamId);
    } else {
      const idx = normFavs.indexOf(teamId);
      if (idx !== -1) normFavs.splice(idx, 1);
    }
    listEl.innerHTML = renderList(searchEl.value);
  });
}
