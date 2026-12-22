// Раздел «Инструменты и аналитика» на реальных данных КХЛ:
// Средняя статистика | Инсайты | Сравнение команд | Лидеры сезона | H2H

import { TEAMS, getTeam } from '../data/teams.js';
import { teamCrest } from '../utils/crest.js';
import { icon } from '../utils/icons.js';
import { escapeHtml, formatRuFullDate, goalDiffText } from '../utils/format.js';
import { renderRadarChart, renderStatBar } from '../utils/charts.js';
import { repository } from '../data/repository.js';
import { renderDemoBanner, renderEmptyState, renderErrorState, renderSkeletonCards } from '../components/States.js';
import { state } from '../state/store.js';

const TOOL_TABS = [
  { id: 'avg', label: 'Средняя стат.' },
  { id: 'insights', label: 'Инсайты' },
  { id: 'compare', label: 'Сравнение' },
  { id: 'players', label: 'Игроки' },
  { id: 'h2h', label: 'H2H' }
];

export async function renderToolsPage(container, params = {}) {
  if (params.tab) state.toolsState.tab = params.tab;
  if (params.teamId) state.toolsState.playerTeam = String(params.teamId);
  if (params.compareA) state.toolsState.compareA = String(params.compareA);
  if (params.compareB) state.toolsState.compareB = String(params.compareB);

  container.innerHTML = `<div class="page-enter">${renderSkeletonCards(3, 120)}</div>`;

  try {
    const { data, meta } = await repository.getToolsBundle(state.standingsFilter.season);
    const allRows = [...(data.standings?.west || []), ...(data.standings?.east || [])];
    const rowByTeam = Object.fromEntries(allRows.map((r) => [String(r.teamId), r]));

    const teamInfo = (id) => {
      const r = rowByTeam[String(id)];
      return getTeam(id) || (r ? { id: r.teamId, name: r.teamName, logoUrl: r.logoUrl, conference: r.conference } : TEAMS[0]);
    };

    // Ensure default selections exist in real standings
    if (allRows.length >= 2) {
      if (!rowByTeam[String(state.toolsState.compareA)]) state.toolsState.compareA = String(allRows[0].teamId);
      if (!rowByTeam[String(state.toolsState.compareB)]) state.toolsState.compareB = String(allRows[1].teamId);
      if (!rowByTeam[String(state.toolsState.h2hA)]) state.toolsState.h2hA = String(allRows[0].teamId);
      if (!rowByTeam[String(state.toolsState.h2hB)]) state.toolsState.h2hB = String(allRows[1].teamId);
    }

    const renderView = async () => {
      const ts = state.toolsState;
      let bodyHtml = '';

      if (ts.tab === 'avg') {
        const sortKey = ts.avgSort || 'gf';
        const sorted = [...allRows].sort((a, b) => {
          if (sortKey === 'ga') return a.avg.ga - b.avg.ga;
          if (sortKey === 'ptsPct') return (b.ptsPct || 0) - (a.ptsPct || 0);
          if (sortKey === 'diff') return (b.gf - b.ga) - (a.gf - a.ga);
          return (b.avg[sortKey] || 0) - (a.avg[sortKey] || 0);
        });

        bodyHtml = `
          <div class="chips-row hide-scrollbar" style="margin-bottom:10px;">
            <button type="button" class="chip ${sortKey === 'gf' ? 'is-active' : ''}" data-avg-sort="gf">Заброшенные ↓</button>
            <button type="button" class="chip ${sortKey === 'ga' ? 'is-active' : ''}" data-avg-sort="ga">Оборона (ШП/М) ↑</button>
            <button type="button" class="chip ${sortKey === 'ptsPct' ? 'is-active' : ''}" data-avg-sort="ptsPct">% очков ↓</button>
            <button type="button" class="chip ${sortKey === 'diff' ? 'is-active' : ''}" data-avg-sort="diff">Разница шайб ↓</button>
          </div>
          <div class="stack-sm">
            ${sorted.map((r, i) => {
              const t = teamInfo(r.teamId);
              return `
                <div class="card card--interactive" data-open-team="${r.teamId}" role="button" tabindex="0" style="padding:12px;">
                  <div class="row-between">
                    <span style="display:flex;align-items:center;gap:9px;min-width:0;">
                      <b style="width:18px;font-size:12px;color:${i < 3 ? 'var(--accent)' : 'var(--text-muted)'};">${i + 1}</b>
                      ${teamCrest(t, 28)}
                      <span style="min-width:0;">
                        <b style="font-size:13px;display:block;" class="truncate">${t.name}</b>
                        <small style="font-size:10.5px;color:var(--text-muted);">${r.conference === 'west' ? 'Запад' : 'Восток'} • ${r.games} и.</small>
                      </span>
                    </span>
                    <span class="tag tag--accent tabular">${r.points} очк.</span>
                  </div>
                  <div class="avg-stat-grid" style="grid-template-columns:repeat(4,1fr);">
                    <div class="avg-metric"><div class="avg-metric__val" style="${sortKey === 'gf' ? 'color:var(--accent);' : ''}">${r.avg.gf}</div><div class="avg-metric__lbl">ШЗ/М</div></div>
                    <div class="avg-metric"><div class="avg-metric__val" style="${sortKey === 'ga' ? 'color:var(--accent);' : ''}">${r.avg.ga}</div><div class="avg-metric__lbl">ШП/М</div></div>
                    <div class="avg-metric"><div class="avg-metric__val" style="${sortKey === 'diff' ? 'color:var(--accent);' : ''}">${goalDiffText(r.gf, r.ga)}</div><div class="avg-metric__lbl">РШ</div></div>
                    <div class="avg-metric"><div class="avg-metric__val" style="${sortKey === 'ptsPct' ? 'color:var(--accent);' : ''}">${r.ptsPct ?? Math.round((r.points / Math.max(1, r.games * 2)) * 100)}%</div><div class="avg-metric__lbl">% очк.</div></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      } else if (ts.tab === 'insights') {
        const list = data.insights || [];
        bodyHtml = list.length ? `
          <div class="stack-md">
            ${list.map((ins) => {
              const h = teamInfo(ins.homeId);
              const a = teamInfo(ins.awayId);
              return `
                <article class="insight-card">
                  <div class="row-between">
                    <span class="tag ${ins.status === 'live' ? 'tag--live' : 'tag--accent'}">${ins.status === 'live' ? 'LIVE' : 'ПРЕВЬЮ'} • ${formatRuFullDate(ins.date)} ${ins.time}</span>
                    <button type="button" class="section-link" data-open-match="${ins.matchId}">Матч ${icon('chevronRight', 14)}</button>
                  </div>
                  <div class="row-between" style="gap:10px;">
                    <div style="display:flex;align-items:center;gap:7px;min-width:0;flex:1;">
                      ${teamCrest(h, 30)}
                      <b style="font-size:13px;" class="truncate">${h.name}</b>
                    </div>
                    <span style="font-size:11px;font-weight:800;color:var(--text-muted);">VS</span>
                    <div style="display:flex;align-items:center;gap:7px;justify-content:flex-end;min-width:0;flex:1;text-align:right;">
                      <b style="font-size:13px;" class="truncate">${a.name}</b>
                      ${teamCrest(a, 30)}
                    </div>
                  </div>
                  <div class="stack-sm">
                    ${ins.highlights.map((text) => `
                      <div class="insight-bullet"><span class="insight-bullet__dot"></span><span>${escapeHtml(text)}</span></div>
                    `).join('')}
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : renderEmptyState({ iconName: 'sparkles', title: 'Нет ближайших игр для анализа', text: 'Инсайты строятся автоматически на основе реального расписания и таблицы.' });
      } else if (ts.tab === 'compare') {
        const teamA = teamInfo(ts.compareA);
        const teamB = teamInfo(ts.compareB);
        const rA = rowByTeam[String(teamA.id)] || allRows[0];
        const rB = rowByTeam[String(teamB.id)] || allRows[1];

        const radarMetrics = [
          { label: 'Атака', aNorm: rA.avg.gf / 4.2, bNorm: rB.avg.gf / 4.2 },
          { label: 'Оборона', aNorm: Math.max(0.15, (4.2 - rA.avg.ga) / 2.6), bNorm: Math.max(0.15, (4.2 - rB.avg.ga) / 2.6) },
          { label: 'Очки', aNorm: (rA.points || 0) / Math.max(...allRows.map((x) => x.points), 1), bNorm: (rB.points || 0) / Math.max(...allRows.map((x) => x.points), 1) },
          { label: '% побед', aNorm: (rA.wins / Math.max(1, rA.games)), bNorm: (rB.wins / Math.max(1, rB.games)) },
          { label: '% очков', aNorm: (rA.ptsPct || 50) / 100, bNorm: (rB.ptsPct || 50) / 100 }
        ];

        const leader = (rA.ptsPct || 0) >= (rB.ptsPct || 0) ? teamA : teamB;

        bodyHtml = `
          <div class="stack-md">
            <div class="card">
              <div class="compare-selectors">
                <select id="cmp-team-a" class="select-field">${allRows.map((r) => { const t = teamInfo(r.teamId); return `<option value="${t.id}" ${String(t.id) === String(teamA.id) ? 'selected' : ''}>${t.name}</option>`; }).join('')}</select>
                <span class="compare-vs">VS</span>
                <select id="cmp-team-b" class="select-field">${allRows.map((r) => { const t = teamInfo(r.teamId); return `<option value="${t.id}" ${String(t.id) === String(teamB.id) ? 'selected' : ''}>${t.name}</option>`; }).join('')}</select>
              </div>

              <div class="compare-crests">
                <button type="button" data-open-team="${teamA.id}" style="display:flex;flex-direction:column;align-items:center;gap:5px;">
                  ${teamCrest(teamA, 48)}
                  <b style="font-size:13px;">${teamA.name}</b>
                  <span style="font-size:11px;color:var(--accent);font-weight:700;">${rA.points} очк. • ${rA.rank} место</span>
                </button>
                <span style="font-size:11px;color:var(--text-muted);font-weight:600;">Сезон</span>
                <button type="button" data-open-team="${teamB.id}" style="display:flex;flex-direction:column;align-items:center;gap:5px;">
                  ${teamCrest(teamB, 48)}
                  <b style="font-size:13px;">${teamB.name}</b>
                  <span style="font-size:11px;color:#4DA3FF;font-weight:700;">${rB.points} очк. • ${rB.rank} место</span>
                </button>
              </div>

              <div class="compare-edge">
                <span style="color:var(--accent);">${icon('sparkles', 16)}</span>
                <span>По проценту набранных очков в сезоне выше <b>${leader.name}</b>.</span>
              </div>
            </div>

            <div class="chart-box">
              <div class="chart-box__title"><span>Радар эффективности</span></div>
              ${renderRadarChart(radarMetrics, teamA.name, teamB.name)}
            </div>

            <div class="card stack-md">
              ${renderStatBar({ label: 'Заброшенные / матч', home: rA.avg.gf, away: rB.avg.gf, decimals: 2 })}
              ${renderStatBar({ label: 'Пропущенные / матч', home: rA.avg.ga, away: rB.avg.ga, decimals: 2, higherIsBetter: false })}
              ${renderStatBar({ label: 'Всего заброшено', home: rA.gf, away: rB.gf })}
              ${renderStatBar({ label: 'Всего пропущено', home: rA.ga, away: rB.ga, higherIsBetter: false })}
              ${renderStatBar({ label: 'Очки в сезоне', home: rA.points, away: rB.points })}
              ${renderStatBar({ label: 'Победы', home: rA.wins, away: rB.wins })}
              ${renderStatBar({ label: 'Процент очков', home: rA.ptsPct || 0, away: rB.ptsPct || 0, decimals: 1, suffix: '%' })}
            </div>
          </div>
        `;
      } else if (ts.tab === 'players') {
        const isGoalie = ts.playerType === 'goalies';
        const baseList = isGoalie ? (data.players?.goalies || []) : (data.players?.skaters || []);
        const filtered = ts.playerTeam === 'all' ? baseList : baseList.filter((p) => String(p.teamId) === String(ts.playerTeam));

        const sorted = [...filtered].sort((a, b) => {
          if (isGoalie) {
            if (ts.playerSort === 'gaa') return (a.gaa || 99) - (b.gaa || 99);
            if (ts.playerSort === 'shutouts') return (b.shutouts || 0) - (a.shutouts || 0);
            return (b.svPct || 0) - (a.svPct || 0);
          }
          return (b[ts.playerSort] || 0) - (a[ts.playerSort] || 0);
        }).slice(0, 30);

        bodyHtml = `
          <div class="stack-sm">
            <div class="segmented">
              <button type="button" class="segmented__btn ${!isGoalie ? 'is-active' : ''}" data-p-type="skaters">Полевые игроки</button>
              <button type="button" class="segmented__btn ${isGoalie ? 'is-active' : ''}" data-p-type="goalies">Вратари</button>
            </div>

            <select id="player-team-filter" class="select-field" style="height:36px;font-size:12.5px;">
              <option value="all" ${ts.playerTeam === 'all' ? 'selected' : ''}>Все клубы КХЛ</option>
              ${allRows.map((r) => { const t = teamInfo(r.teamId); return `<option value="${t.id}" ${String(ts.playerTeam) === String(t.id) ? 'selected' : ''}>${t.name}</option>`; }).join('')}
            </select>

            <div class="chips-row hide-scrollbar">
              ${isGoalie ? `
                <button type="button" class="chip ${ts.playerSort === 'svPct' || !['gaa', 'shutouts'].includes(ts.playerSort) ? 'is-active' : ''}" data-p-sort="svPct">% отражённых</button>
                <button type="button" class="chip ${ts.playerSort === 'gaa' ? 'is-active' : ''}" data-p-sort="gaa">КН ↑</button>
                <button type="button" class="chip ${ts.playerSort === 'shutouts' ? 'is-active' : ''}" data-p-sort="shutouts">Сухие игры</button>
              ` : `
                <button type="button" class="chip ${ts.playerSort === 'points' ? 'is-active' : ''}" data-p-sort="points">Очки</button>
                <button type="button" class="chip ${ts.playerSort === 'goals' ? 'is-active' : ''}" data-p-sort="goals">Голы</button>
                <button type="button" class="chip ${ts.playerSort === 'assists' ? 'is-active' : ''}" data-p-sort="assists">Передачи</button>
                <button type="button" class="chip ${ts.playerSort === 'pim' ? 'is-active' : ''}" data-p-sort="pim">Штраф</button>
              `}
            </div>

            <div class="stack-sm">
              ${sorted.length ? sorted.map((p, idx) => {
                const t = teamInfo(p.teamId);
                return `
                  <div class="player-card" data-open-team="${p.teamId}" role="button" tabindex="0">
                    <span class="player-rank ${idx < 3 ? 'player-rank--top' : ''}">${idx + 1}</span>
                    <div style="min-width:0;display:flex;align-items:center;gap:8px;">
                      ${p.photoUrl ? `<img src="${p.photoUrl}" alt="" style="width:32px;height:32px;border-radius:9px;object-fit:cover;flex-shrink:0;background:var(--bg-secondary);" onerror="this.style.display='none';" />` : ''}
                      <div style="min-width:0;">
                        <div class="player-name truncate">${escapeHtml(p.name)} <span class="tag" style="padding:1px 5px;font-size:9.5px;">${p.pos}</span></div>
                        <div class="player-team">${teamCrest(t, 15)} <span>${p.teamName || t?.name || ''} • ${p.games || 0} и.</span></div>
                      </div>
                    </div>
                    <div class="player-stats-row">
                      ${isGoalie ? `
                        <div><div class="p-stat__val p-stat__val--accent">${p.svPct ? `${p.svPct}%` : '—'}</div><div class="p-stat__lbl">%ОБ</div></div>
                        <div><div class="p-stat__val">${p.gaa || '—'}</div><div class="p-stat__lbl">КН</div></div>
                        <div><div class="p-stat__val">${p.shutouts || 0}</div><div class="p-stat__lbl">СМ</div></div>
                      ` : `
                        <div><div class="p-stat__val">${p.goals || 0}</div><div class="p-stat__lbl">Г</div></div>
                        <div><div class="p-stat__val">${p.assists || 0}</div><div class="p-stat__lbl">П</div></div>
                        <div><div class="p-stat__val p-stat__val--accent">${p.points || 0}</div><div class="p-stat__lbl">О</div></div>
                      `}
                    </div>
                  </div>
                `;
              }).join('') : renderEmptyState({ iconName: 'users', title: 'Игроки не найдены', text: 'Выберите «Все клубы КХЛ», чтобы увидеть всех лидеров лиги.' })}
            </div>
          </div>
        `;
      } else if (ts.tab === 'h2h') {
        const { data: h2h } = await repository.getH2H(ts.h2hA, ts.h2hB);
        const tA = teamInfo(ts.h2hA);
        const tB = teamInfo(ts.h2hB);

        bodyHtml = `
          <div class="stack-md">
            <div class="card stack-md">
              <div class="compare-selectors">
                <select id="h2h-team-a" class="select-field">${allRows.map((r) => { const t = teamInfo(r.teamId); return `<option value="${t.id}" ${String(t.id) === String(ts.h2hA) ? 'selected' : ''}>${t.name}</option>`; }).join('')}</select>
                <span class="compare-vs">VS</span>
                <select id="h2h-team-b" class="select-field">${allRows.map((r) => { const t = teamInfo(r.teamId); return `<option value="${t.id}" ${String(t.id) === String(ts.h2hB) ? 'selected' : ''}>${t.name}</option>`; }).join('')}</select>
              </div>

              ${h2h.total > 0 ? `
                <div class="h2h-banner">
                  <div class="h2h-stat">
                    <div class="h2h-stat__num" style="color:var(--accent);">${h2h.winsA}</div>
                    <div class="h2h-stat__lbl">${tA.name}</div>
                  </div>
                  <div class="h2h-stat">
                    <div class="h2h-stat__num">${h2h.total}</div>
                    <div class="h2h-stat__lbl">Встреч</div>
                  </div>
                  <div class="h2h-stat">
                    <div class="h2h-stat__num" style="color:#4DA3FF;">${h2h.winsB}</div>
                    <div class="h2h-stat__lbl">${tB.name}</div>
                  </div>
                </div>
                <div class="stack-sm">
                  ${(h2h.games || []).map((g) => `
                    <div class="fav-match-mini" ${g.id ? `data-open-match="${g.id}" role="button" tabindex="0"` : ''}>
                      <div class="fav-match-mini__left">
                        <div class="fav-match-mini__teams">${g.homeName || teamInfo(g.homeId).name} — ${g.awayName || teamInfo(g.awayId).name}</div>
                        <div class="fav-match-mini__meta">${formatRuFullDate(g.date)} ${g.ot ? '• ОТ/Б' : ''}</div>
                      </div>
                      <span class="tag tag--accent tabular">${g.homeScore}:${g.awayScore}</span>
                    </div>
                  `).join('')}
                </div>
              ` : renderEmptyState({ iconName: 'history', title: 'Нет недавнего H2H в кэше пары', text: h2h.note || 'Откройте любой матч между этими клубами, чтобы увидеть полную историю личных встреч.' })}
            </div>
          </div>
        `;
      }

      container.innerHTML = `
        <div class="page-enter">
          <div class="row-between" style="margin-bottom:10px;">
            <h1 class="section-title" style="font-size:19px;">Аналитика и инструменты</h1>
            <button type="button" class="btn btn--secondary btn--sm" data-nav="standings">${icon('trophy', 13)} Таблица</button>
          </div>

          <div class="chips-row hide-scrollbar" style="margin-bottom:10px;">
            ${TOOL_TABS.map((tab) => `
              <button type="button" class="chip ${ts.tab === tab.id ? 'is-active' : ''}" data-t-tab="${tab.id}">${tab.label}</button>
            `).join('')}
          </div>

          ${meta.isDemo ? renderDemoBanner(true) : ''}

          <div style="margin-top:12px;">${bodyHtml}</div>
        </div>
      `;

      container.querySelectorAll('[data-t-tab]').forEach((btn) => {
        btn.addEventListener('click', () => { state.toolsState.tab = btn.dataset.tTab; renderView(); });
      });
      container.querySelectorAll('[data-avg-sort]').forEach((btn) => {
        btn.addEventListener('click', () => { state.toolsState.avgSort = btn.dataset.avgSort; renderView(); });
      });
      container.querySelector('#cmp-team-a')?.addEventListener('change', (e) => { state.toolsState.compareA = e.target.value; renderView(); });
      container.querySelector('#cmp-team-b')?.addEventListener('change', (e) => { state.toolsState.compareB = e.target.value; renderView(); });
      container.querySelector('#h2h-team-a')?.addEventListener('change', (e) => { state.toolsState.h2hA = e.target.value; renderView(); });
      container.querySelector('#h2h-team-b')?.addEventListener('change', (e) => { state.toolsState.h2hB = e.target.value; renderView(); });
      container.querySelectorAll('[data-p-type]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.toolsState.playerType = btn.dataset.pType;
          state.toolsState.playerSort = btn.dataset.pType === 'goalies' ? 'svPct' : 'points';
          renderView();
        });
      });
      container.querySelector('#player-team-filter')?.addEventListener('change', (e) => { state.toolsState.playerTeam = e.target.value; renderView(); });
      container.querySelectorAll('[data-p-sort]').forEach((btn) => {
        btn.addEventListener('click', () => { state.toolsState.playerSort = btn.dataset.pSort; renderView(); });
      });
    };

    await renderView();
  } catch (err) {
    container.innerHTML = `<div class="page-enter">${renderErrorState(err.message)}</div>`;
  }
}
