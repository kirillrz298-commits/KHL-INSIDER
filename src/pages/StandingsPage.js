// Турнирная таблица КХЛ — реальные данные seasons 2026/27 & 2025/26

import { getTeam } from '../data/teams.js';
import { teamCrest } from '../utils/crest.js';
import { goalDiffText } from '../utils/format.js';
import { SEASONS } from '../config.js';
import { repository } from '../data/repository.js';
import { renderDemoBanner, renderErrorState, renderSkeletonCards } from '../components/States.js';
import { state } from '../state/store.js';

export async function renderStandingsPage(container) {
  container.innerHTML = `<div class="page-enter">${renderSkeletonCards(1, 380)}</div>`;

  try {
    const season = state.standingsFilter.season;
    const { data, meta } = await repository.getStandings(season);

    const conf = state.standingsFilter.conference;
    const rows = conf === 'east' ? (data.east || []) : (data.west || []);

    container.innerHTML = `
      <div class="page-enter">
        <div class="row-between" style="margin-bottom:10px;">
          <h1 class="section-title" style="font-size:19px;">Турнирная таблица</h1>
          <select id="standings-season" class="select-field" style="width:auto;height:34px;padding:0 10px;font-size:12px;">
            ${SEASONS.map((s) => `<option value="${s.id}" ${season === s.id ? 'selected' : ''}>Сезон ${s.label}</option>`).join('')}
          </select>
        </div>

        <div class="segmented" style="margin-bottom:10px;">
          <button type="button" class="segmented__btn ${conf === 'east' ? 'is-active' : ''}" data-conf="east">Восточная конференция</button>
          <button type="button" class="segmented__btn ${conf === 'west' ? 'is-active' : ''}" data-conf="west">Западная конференция</button>
        </div>

        ${renderDemoBanner(meta.isDemo, { liveCount: state.liveCount, updatedAt: data.updatedAt || meta.updatedAt })}

        <div class="standings-wrap" style="margin-top:12px;">
          <div class="standings-scroll hide-scrollbar">
            <table class="standings-table">
              <thead>
                <tr>
                  <th class="num">#</th>
                  <th style="text-align:left;">Команда</th>
                  <th class="num">И</th>
                  <th class="num">В</th>
                  <th class="num">П</th>
                  <th class="num">Шайбы</th>
                  <th class="num">РШ</th>
                  <th class="num">L10</th>
                  <th class="num">О</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map((r, idx) => {
                  const t = getTeam(r.teamId) || { id: r.teamId, name: r.teamName, logoUrl: r.logoUrl };
                  const playoffCls = idx < 8 ? 'playoff-zone' : '';
                  const cutoffCls = idx === 7 ? 'playoff-cutoff' : '';
                  return `
                    <tr class="${playoffCls} ${cutoffCls}" data-open-team="${r.teamId}">
                      <td class="rank-col tabular">${r.rank}</td>
                      <td class="team-col">
                        ${teamCrest(t, 24)}
                        <span class="truncate">${t.name || r.teamName}</span>
                      </td>
                      <td class="num">${r.games}</td>
                      <td class="num">${r.wins}</td>
                      <td class="num">${r.losses}</td>
                      <td class="num">${r.gf}:${r.ga}</td>
                      <td class="num">${goalDiffText(r.gf, r.ga)}</td>
                      <td class="num" style="color:var(--text-muted);font-size:11px;">${r.l10 || '—'}</td>
                      <td class="num pts">${r.points}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div class="standings-legend">
            <span><b style="color:var(--accent);">1–8 места</b> — зона плей-офф Кубка Стэнли</span>
            <span>NHL.com • нажмите на клуб</span>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-conf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.standingsFilter.conference = btn.dataset.conf;
        renderStandingsPage(container);
      });
    });

    container.querySelector('#standings-season')?.addEventListener('change', (e) => {
      state.standingsFilter.season = e.target.value;
      renderStandingsPage(container);
    });
  } catch (err) {
    container.innerHTML = `<div class="page-enter">${renderErrorState(err.message)}</div>`;
  }
}
