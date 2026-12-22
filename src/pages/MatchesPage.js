// Раздел «Матчи» — реальное расписание КХЛ по датам, LIVE-фильтр и фильтр по клубам

import { icon } from '../utils/icons.js';
import { formatRuFullDate, getDateKey, pluralize } from '../utils/format.js';
import { TEAMS } from '../data/teams.js';
import { repository } from '../data/repository.js';
import { renderMatchRowCard } from '../components/MatchCard.js';
import { renderDemoBanner, renderEmptyState, renderErrorState, renderSkeletonCards } from '../components/States.js';
import { state } from '../state/store.js';

export async function renderMatchesPage(container, _params = {}, opts = {}) {
  const f = state.matchesFilter;
  const targetDate = f.datePreset === 'yesterday'
    ? getDateKey(-1)
    : f.datePreset === 'today'
      ? getDateKey(0)
      : f.datePreset === 'tomorrow'
        ? getDateKey(1)
        : (f.customDate || getDateKey(0));

  if (!opts.silent) {
    container.innerHTML = `<div class="page-enter">${renderSkeletonCards(4, 118)}</div>`;
  }

  try {
    const { data: dayMatches, meta } = await repository.getMatches(targetDate, { skipCache: Boolean(opts.silent) });
    const liveOnDay = dayMatches.filter((m) => m.status === 'live').length;
    if (targetDate === getDateKey(0)) state.liveCount = liveOnDay;

    const filtered = dayMatches.filter((m) => {
      if (f.status !== 'all' && m.status !== f.status) return false;
      if (f.teamId !== 'all' && String(m.homeId) !== String(f.teamId) && String(m.awayId) !== String(f.teamId)) return false;
      return true;
    });

    const statusOrder = { live: 0, scheduled: 1, finished: 2 };
    filtered.sort((a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) || (a.startAt || 0) - (b.startAt || 0));

    container.innerHTML = `
      <div class="page-enter">
        <div class="section-header" style="margin-bottom:10px;">
          <h1 class="section-title" style="font-size:19px;">Матчи НХЛ</h1>
          <span class="tag">${filtered.length} ${pluralize(filtered.length, 'матч', 'матча', 'матчей')}</span>
        </div>

        <div class="date-strip">
          <div class="segmented">
            <button type="button" class="segmented__btn ${f.datePreset === 'yesterday' ? 'is-active' : ''}" data-m-preset="yesterday">Вчера</button>
            <button type="button" class="segmented__btn ${f.datePreset === 'today' ? 'is-active' : ''}" data-m-preset="today">Сегодня</button>
            <button type="button" class="segmented__btn ${f.datePreset === 'tomorrow' ? 'is-active' : ''}" data-m-preset="tomorrow">Завтра</button>
          </div>
          <label class="date-picker-btn" aria-label="Выбрать дату в календаре" style="${f.datePreset === 'custom' ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
            ${icon('calendar', 18)}
            <input type="date" id="matches-date-input" value="${targetDate}" />
          </label>
        </div>

        ${f.datePreset === 'custom' ? `
          <div class="selected-date-info">
            ${icon('calendar', 13)}
            <span>Выбрана дата: ${formatRuFullDate(targetDate)}</span>
            <button type="button" data-m-preset="today" style="margin-left:4px;color:var(--text-primary);">${icon('x', 13)}</button>
          </div>
        ` : ''}

        <div class="matches-filters hide-scrollbar">
          <button type="button" class="chip ${f.status === 'all' ? 'is-active' : ''}" data-m-status="all">Все (${dayMatches.length})</button>
          <button type="button" class="chip ${f.status === 'live' ? 'is-active' : ''}" data-m-status="live">LIVE (${liveOnDay})</button>
          <button type="button" class="chip ${f.status === 'scheduled' ? 'is-active' : ''}" data-m-status="scheduled">Скоро</button>
          <button type="button" class="chip ${f.status === 'finished' ? 'is-active' : ''}" data-m-status="finished">Завершён</button>
        </div>

        <div style="margin-bottom:12px;">
          <select id="matches-team-filter" class="select-field" aria-label="Фильтр по команде">
            <option value="all" ${f.teamId === 'all' ? 'selected' : ''}>Все команды НХЛ</option>
            ${TEAMS.map((t) => `<option value="${t.id}" ${String(f.teamId) === String(t.id) ? 'selected' : ''}>${t.name}${t.city ? ` (${t.city})` : ''}</option>`).join('')}
          </select>
        </div>

        ${renderDemoBanner(meta.isDemo, { liveCount: state.liveCount, updatedAt: meta.updatedAt })}

        <div class="date-group-label" style="margin-top:12px;">
          <span>${formatRuFullDate(targetDate)}</span>
          ${f.teamId !== 'all' || f.status !== 'all' ? `<button type="button" data-m-reset style="color:var(--accent);font-size:11.5px;">Сбросить фильтры</button>` : ''}
        </div>

        <div class="matches-list" style="margin-top:8px;">
          ${filtered.length
            ? filtered.map((m) => renderMatchRowCard(m)).join('')
            : renderEmptyState({
                iconName: f.status === 'live' ? 'activity' : 'calendar',
                title: f.status === 'live' ? 'Сейчас LIVE-матчей нет' : 'На выбранную дату матчей нет',
                text: f.status === 'live'
                  ? 'Когда матчи начнутся, они автоматически появятся здесь с живым счётом и временем периодов.'
                  : 'Попробуйте выбрать другую дату в календаре или сбросить фильтры.',
                actionLabel: f.status === 'live' ? 'Показать все матчи дня' : 'Показать сегодня',
                actionAttr: 'data-m-reset-all'
              })}
        </div>
      </div>
    `;

    container.querySelectorAll('[data-m-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.matchesFilter.datePreset = btn.dataset.mPreset;
        renderMatchesPage(container);
      });
    });

    container.querySelector('#matches-date-input')?.addEventListener('change', (e) => {
      if (!e.target.value) return;
      state.matchesFilter.datePreset = 'custom';
      state.matchesFilter.customDate = e.target.value;
      renderMatchesPage(container);
    });

    container.querySelectorAll('[data-m-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.matchesFilter.status = btn.dataset.mStatus;
        renderMatchesPage(container);
      });
    });

    container.querySelector('#matches-team-filter')?.addEventListener('change', (e) => {
      state.matchesFilter.teamId = e.target.value;
      renderMatchesPage(container);
    });

    container.querySelector('[data-m-reset]')?.addEventListener('click', () => {
      state.matchesFilter.status = 'all';
      state.matchesFilter.teamId = 'all';
      renderMatchesPage(container);
    });

    container.querySelector('[data-m-reset-all]')?.addEventListener('click', () => {
      state.matchesFilter.status = 'all';
      state.matchesFilter.teamId = 'all';
      if (f.status !== 'live') state.matchesFilter.datePreset = 'today';
      renderMatchesPage(container);
    });
  } catch (err) {
    if (!opts.silent) {
      container.innerHTML = `<div class="page-enter">${renderErrorState(err.message)}</div>`;
    }
  }
}
