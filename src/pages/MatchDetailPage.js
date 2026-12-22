// Подробная страница матча — реальный счёт, время, статистика, трекинг игроков, текстовый онлайн и H2H

import { getTeam } from '../data/teams.js';
import { teamCrest } from '../utils/crest.js';
import { icon } from '../utils/icons.js';
import { escapeHtml, formatRuFullDate, statusLabel } from '../utils/format.js';
import { renderMomentumChart, renderStatBar } from '../utils/charts.js';
import { repository } from '../data/repository.js';
import { renderDemoBanner, renderEmptyState, renderErrorState, renderSkeletonCards } from '../components/States.js';
import { hasMatchAlert, isFavMatch } from '../state/store.js';

let _lastMatchTab = 'overview';
let _lastRosterSide = 'home';

export async function renderMatchDetailPage(container, params = {}, opts = {}) {
  const matchId = params.id;
  if (!opts.silent) {
    container.innerHTML = `<div class="page-enter">${renderSkeletonCards(1, 210)}<div style="margin-top:12px;">${renderSkeletonCards(2, 110)}</div></div>`;
  }

  try {
    const { data: match, meta } = await repository.getMatchById(matchId, { skipCache: Boolean(opts.silent) });
    if (!match) {
      container.innerHTML = renderEmptyState({
        iconName: 'alert',
        title: 'Матч не найден',
        text: 'Возможно, идентификатор матча устарел.',
        actionLabel: 'К расписанию',
        actionAttr: 'data-nav="matches"'
      });
      return;
    }

    const home = match.homeTeam || getTeam(match.homeId);
    const away = match.awayTeam || getTeam(match.awayId);

    const renderContent = () => {
      const hasScore = match.status !== 'scheduled';
      const fav = isFavMatch(match.id);
      const alertOn = hasMatchAlert(match.id);

      let tabHtml = '';

      if (_lastMatchTab === 'overview') {
        const goals = (match.events || []).filter((e) => e.type === 'goal');
        const allEvents = match.events || [];
        const textFeed = (match.textEvents || []).slice(0, 12);

        tabHtml = `
          <div class="stack-md">
            ${allEvents.length ? `
              <div class="chart-box">
                ${renderMomentumChart(match.momentum || [], home?.abbr || 'ДОМ', away?.abbr || 'ГОС')}
              </div>
            ` : ''}

            <div class="card">
              <div class="chart-box__title">
                <span>Голы и удаления</span>
                <span class="tag">${goals.length} шайб</span>
              </div>
              ${allEvents.length ? `
                <div class="timeline-list">
                  ${allEvents.map((ev) => {
          const evTeam = String(ev.teamId) === String(match.homeId) ? home : String(ev.teamId) === String(match.awayId) ? away : getTeam(ev.teamId);
          const isGoal = ev.type === 'goal';
          return `
                      <div class="event-item ${isGoal ? 'event-item--goal' : ''}">
                        <span class="event-item__time ${!isGoal ? 'event-item__time--pen' : ''}">${ev.time}</span>
                        <div>
                          <div class="event-item__title">
                            <span>${isGoal ? 'ГОЛ' : 'Удаление'} • ${evTeam?.name || ''}</span>
                            ${isGoal && ev.scoreAfter ? `<span class="tag tag--accent tabular">${ev.scoreAfter}</span>` : ''}
                            ${!isGoal && ev.duration ? `<span class="tag">${ev.duration}</span>` : ''}
                            ${isGoal && ev.situation && ev.situation !== 'Равн.' ? `<span class="tag tag--info">${escapeHtml(ev.situation)}</span>` : ''}
                          </div>
                          <div class="event-item__desc">
                            <b>${escapeHtml(ev.player)}</b>
                            ${isGoal
              ? (ev.assists ? ` — передачи: ${escapeHtml(ev.assists)}` : ' — без передач')
              : ` — ${escapeHtml(ev.reason)}`}
                          </div>
                        </div>
                      </div>
                    `;
        }).join('')}
                </div>
              ` : renderEmptyState({
          iconName: 'clock',
          title: hasScore ? 'Событий пока нет' : 'Матч ещё не начался',
          text: hasScore
            ? 'Официальный протокол обновляется автоматически.'
            : 'Голы, удаления и текстовый онлайн появятся после стартового вбрасывания.'
        })}
            </div>

            ${textFeed.length ? `
              <div class="card">
                <div class="chart-box__title"><span>Текстовая трансляция</span><span class="tag">${textFeed.length}</span></div>
                <div class="timeline-list">
                  ${textFeed.map((te) => `
                    <div class="event-item">
                      <span class="event-item__time" style="color:var(--text-secondary);">${escapeHtml(te.time || te.clockTime || '')}</span>
                      <div>
                        <div class="event-item__desc" style="color:var(--text-primary);margin-top:0;">${escapeHtml(te.text)}</div>
                        ${te.score ? `<span class="tag" style="margin-top:4px;">Счёт ${escapeHtml(te.score)}</span>` : ''}
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        `;
      } else if (_lastMatchTab === 'stats') {
        const s = match.stats || {};
        tabHtml = `
          <div class="card stack-md">
            <div class="row-between" style="font-size:12px;font-weight:800;">
              <span style="color:var(--accent);">${home?.name}</span>
              <span style="color:var(--text-muted);">Статистика матча</span>
              <span style="color:#4DA3FF;">${away?.name}</span>
            </div>
            ${renderStatBar({ label: 'Всего бросков', home: s.shots?.[0], away: s.shots?.[1] })}
            ${renderStatBar({ label: 'Броски в створ', home: s.sog?.[0], away: s.sog?.[1] })}
            ${renderStatBar({ label: 'Вбрасывания (%)', home: s.faceoffPct?.[0], away: s.faceoffPct?.[1], suffix: '%' })}
            ${renderStatBar({ label: 'Большинство (%)', home: s.ppPct?.[0], away: s.ppPct?.[1], suffix: '%' })}
            ${renderStatBar({ label: 'Блокированные броски', home: s.blocks?.[0], away: s.blocks?.[1] })}
            ${renderStatBar({ label: 'Силовые приёмы', home: s.hits?.[0], away: s.hits?.[1] })}
            ${renderStatBar({ label: 'Штрафное время (мин)', home: s.pim?.[0], away: s.pim?.[1], higherIsBetter: false })}
            <div class="row-between" style="font-size:11px;color:var(--text-muted);padding-top:6px;border-top:1px solid var(--divider);">
              <span>Большинство: <b>${s.ppRatio?.[0] || '0/0'}</b> • Вбрас.: <b>${s.faceoffWins?.[0] ?? 0}</b></span>
              <span><b>${s.faceoffWins?.[1] ?? 0}</b> • <b>${s.ppRatio?.[1] || '0/0'}</b></span>
            </div>
          </div>
        `;
      } else if (_lastMatchTab === 'rosters') {
        const roster = _lastRosterSide === 'home' ? match.rosters?.home : match.rosters?.away;
        const renderGroup = (title, players, isGoalie = false) => {
          if (!players?.length) return '';
          return `
            <div class="roster-group-title">${title} (${players.length})</div>
            <div class="card" style="padding:2px 10px;">
              ${players.map((p) => {
            const avatar = p.photoUrl
              ? `<img src="${p.photoUrl}" alt="${escapeHtml(p.name)}" style="width:30px;height:30px;border-radius:8px;object-fit:cover;background:var(--bg-secondary);" onerror="this.style.display='none';" />`
              : `<span class="roster-num">${p.num}</span>`;
            const sub = isGoalie
              ? `${p.pos} • #${p.num}`
              : `${p.pos} • #${p.num}${p.toi ? ` • ${p.toi} мин` : ''}${p.topSpeed ? ` • ${p.topSpeed} км/ч` : ''}`;
            const statTxt = isGoalie
              ? (p.svPct ? `${p.svPct}%` : '—')
              : (p.points != null ? `${p.points} (${p.goals}+${p.assists})` : `${p.goals} г. • ${p.shots} бр.`);
            return `
                  <div class="roster-row">
                    ${avatar}
                    <div>
                      <div class="roster-name">${escapeHtml(p.name)}</div>
                      <div class="roster-meta">${sub}</div>
                    </div>
                    <div class="roster-stats">${statTxt}</div>
                  </div>
                `;
          }).join('')}
            </div>
          `;
        };

        const hasAny = (roster?.goalies?.length || 0) + (roster?.defenders?.length || 0) + (roster?.forwards?.length || 0) > 0;
        tabHtml = `
          <div class="stack-sm">
            <div class="segmented">
              <button type="button" class="segmented__btn ${_lastRosterSide === 'home' ? 'is-active' : ''}" data-r-side="home">${home?.name}</button>
              <button type="button" class="segmented__btn ${_lastRosterSide === 'away' ? 'is-active' : ''}" data-r-side="away">${away?.name}</button>
            </div>
            ${hasAny ? `
              ${renderGroup('Вратари', roster?.goalies, true)}
              ${renderGroup('Защитники', roster?.defenders)}
              ${renderGroup('Нападающие', roster?.forwards)}
            ` : renderEmptyState({
          iconName: 'users',
          title: 'Составы ещё не опубликованы',
          text: 'Официальная заявка появляется ближе к началу матча.'
        })}
          </div>
        `;
      } else if (_lastMatchTab === 'h2h') {
        const h2h = match.h2h;
        tabHtml = `
          <div class="card stack-md">
            <div class="chart-box__title">
              <span>Личные встречи (всего ${h2h?.total || 0})</span>
            </div>
            <div class="h2h-banner">
              <div class="h2h-stat">
                <div class="h2h-stat__num" style="color:var(--accent);">${h2h?.winsA || 0}</div>
                <div class="h2h-stat__lbl">${home?.name}</div>
              </div>
              <div class="h2h-stat">
                <div class="h2h-stat__num">${h2h?.total || 0}</div>
                <div class="h2h-stat__lbl">Игр</div>
              </div>
              <div class="h2h-stat">
                <div class="h2h-stat__num" style="color:#4DA3FF;">${h2h?.winsB || 0}</div>
                <div class="h2h-stat__lbl">${away?.name}</div>
              </div>
            </div>

            ${(h2h?.games || []).length ? `
              <div class="stack-sm">
                ${h2h.games.map((g) => {
          const ghName = g.homeName || getTeam(g.homeId)?.name || '';
          const gaName = g.awayName || getTeam(g.awayId)?.name || '';
          return `
                    <div class="fav-match-mini" ${g.id ? `data-open-match="${g.id}" role="button" tabindex="0"` : ''}>
                      <div class="fav-match-mini__left">
                        <div class="fav-match-mini__teams">${ghName} — ${gaName}</div>
                        <div class="fav-match-mini__meta">${formatRuFullDate(g.date)} ${g.ot ? '• ОТ/Б' : ''}</div>
                      </div>
                      <span class="tag tag--accent tabular">${g.homeScore}:${g.awayScore}</span>
                    </div>
                  `;
        }).join('')}
              </div>
            ` : ''}
          </div>
        `;
      }

      container.innerHTML = `
        <div class="page-enter">
          <div class="match-hero ${match.status === 'live' ? 'match-hero--live' : ''}">
            <div class="match-hero__top">
              <span class="status-badge status-badge--${match.status}">${statusLabel(match.status)}</span>
              <span class="match-hero__venue">${icon('mapPin', 13)} ${escapeHtml(match.venue || match.city || '')}</span>
            </div>

            <div class="match-hero__board">
              <button type="button" class="mh-team" data-open-team="${match.homeId}">
                ${teamCrest(home, 54)}
                <span class="mh-team__name">${home?.name}</span>
                <span class="mh-team__city">${home?.city || ''}</span>
              </button>

              <div class="mh-score-box">
                <div class="mh-score tabular">${hasScore ? `${match.homeScore}:${match.awayScore}` : match.time}</div>
                <div class="mh-sub ${match.status === 'live' ? 'mh-sub--live' : ''}">${match.period || formatRuFullDate(match.date)}</div>
              </div>

              <button type="button" class="mh-team" data-open-team="${match.awayId}">
                ${teamCrest(away, 54)}
                <span class="mh-team__name">${away?.name}</span>
                <span class="mh-team__city">${away?.city || ''}</span>
              </button>
            </div>

            ${match.periods?.length ? `
              <div class="periods-grid">
                ${match.periods.map((p) => `
                  <div class="period-box">
                    <div class="period-box__label">${p.label}</div>
                    <div class="period-box__score tabular">${p.home}:${p.away}</div>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <div class="match-hero__actions">
              <button type="button" class="btn ${fav ? 'btn--primary' : 'btn--secondary'} btn--sm" style="flex:1;" data-toggle-fav-match="${match.id}" data-refresh-match>
                ${icon('star', 14, { fill: fav ? 'currentColor' : 'none' })} ${fav ? 'В избранном' : 'В избранное'}
              </button>
              <button type="button" class="btn ${alertOn ? 'btn--primary' : 'btn--secondary'} btn--sm" style="flex:1;" data-toggle-alert-match="${match.id}" data-refresh-match>
                ${icon(alertOn ? 'bell' : 'bellOff', 14)} ${alertOn ? 'Увед. вкл' : 'Напомнить'}
              </button>
            </div>
          </div>

          ${renderDemoBanner(meta.isDemo, { liveCount: match.status === 'live' ? 1 : 0, updatedAt: match.updatedAt || meta.updatedAt })}

          <div class="segmented" style="margin:14px 0 12px;">
            <button type="button" class="segmented__btn ${_lastMatchTab === 'overview' ? 'is-active' : ''}" data-md-tab="overview">Обзор</button>
            <button type="button" class="segmented__btn ${_lastMatchTab === 'stats' ? 'is-active' : ''}" data-md-tab="stats">Стат.</button>
            <button type="button" class="segmented__btn ${_lastMatchTab === 'rosters' ? 'is-active' : ''}" data-md-tab="rosters">Составы</button>
            <button type="button" class="segmented__btn ${_lastMatchTab === 'h2h' ? 'is-active' : ''}" data-md-tab="h2h">H2H</button>
          </div>

          ${tabHtml}
        </div>
      `;

      container.querySelectorAll('[data-md-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          _lastMatchTab = btn.dataset.mdTab;
          renderContent();
        });
      });

      container.querySelectorAll('[data-r-side]').forEach((btn) => {
        btn.addEventListener('click', () => {
          _lastRosterSide = btn.dataset.rSide;
          renderContent();
        });
      });

      container.querySelectorAll('[data-refresh-match]').forEach((btn) => {
        btn.addEventListener('click', () => setTimeout(renderContent, 20));
      });
    };

    renderContent();
  } catch (err) {
    if (!opts.silent) {
      container.innerHTML = `<div class="page-enter">${renderErrorState(err.message)}</div>`;
    }
  }
}
