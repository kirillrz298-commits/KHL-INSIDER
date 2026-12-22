// Страница профиля клуба (реальные данные КХЛ, тренер, состав, матчи)

import { teamCrest } from '../utils/crest.js';
import { icon } from '../utils/icons.js';
import { escapeHtml, goalDiffText } from '../utils/format.js';
import { repository } from '../data/repository.js';
import { renderMatchRowCard } from '../components/MatchCard.js';
import { renderDemoBanner, renderEmptyState, renderErrorState, renderSkeletonCards } from '../components/States.js';
import { hasTeamAlert, isFavTeam, navigate, state } from '../state/store.js';

export async function renderTeamDetailPage(container, params = {}) {
  container.innerHTML = `<div class="page-enter">${renderSkeletonCards(1, 200)}<div style="margin-top:12px;">${renderSkeletonCards(2, 100)}</div></div>`;

  try {
    const { data, meta } = await repository.getTeamDetail(params.id, state.standingsFilter.season);
    if (!data?.team) {
      container.innerHTML = renderEmptyState({
        iconName: 'shield',
        title: 'Клуб не найден',
        actionLabel: 'На главную',
        actionAttr: 'data-nav="home"'
      });
      return;
    }

    const { team, standing, roster, matches } = data;
    let tab = 'overview';

    const renderView = () => {
      const fav = isFavTeam(team.id);
      const alertOn = hasTeamAlert(team.id);

      let tabContent = '';
      if (tab === 'overview') {
        tabContent = `
          <div class="stack-md">
            ${standing ? `
              <div class="card stack-sm">
                <div class="row-between">
                  <b style="font-size:13.5px;">Статистика сезона</b>
                  <span class="tag tag--accent">${standing.ptsPct ?? Math.round((standing.points / Math.max(1, standing.games * 2)) * 100)}% очков</span>
                </div>
                <div class="avg-stat-grid" style="grid-template-columns:repeat(4,1fr);">
                  <div class="avg-metric"><div class="avg-metric__val" style="color:var(--accent);">${standing.avg.gf}</div><div class="avg-metric__lbl">ШЗ/М</div></div>
                  <div class="avg-metric"><div class="avg-metric__val">${standing.avg.ga}</div><div class="avg-metric__lbl">ШП/М</div></div>
                  <div class="avg-metric"><div class="avg-metric__val">${standing.gf}</div><div class="avg-metric__lbl">Забито</div></div>
                  <div class="avg-metric"><div class="avg-metric__val">${standing.ga}</div><div class="avg-metric__lbl">Проп.</div></div>
                </div>
                ${team.headCoach ? `<div style="font-size:12px;color:var(--text-secondary);padding-top:4px;">Главный тренер: <b style="color:var(--text-primary);">${escapeHtml(team.headCoach)}</b></div>` : ''}
              </div>
            ` : ''}

            <div class="section-header" style="margin-bottom:4px;">
              <h3 class="section-title" style="font-size:15px;">Ближайшие и недавние матчи</h3>
            </div>
            <div class="stack-sm">
              ${(matches || []).length
            ? matches.map((m) => renderMatchRowCard(m)).join('')
            : renderEmptyState({ iconName: 'calendar', title: 'Нет матчей', text: 'Расписание доступно в разделе «Матчи».' })}
            </div>
          </div>
        `;
      } else {
        const group = (title, list, isGoalie = false) => {
          if (!list?.length) return '';
          return `
            <div class="roster-group-title">${title} (${list.length})</div>
            <div class="card" style="padding:2px 10px;">
              ${list.map((p) => {
            const avatar = p.photoUrl
              ? `<img src="${p.photoUrl}" alt="" style="width:30px;height:30px;border-radius:8px;object-fit:cover;background:var(--bg-secondary);" onerror="this.style.display='none';" />`
              : `<span class="roster-num">${p.num}</span>`;
            return `
                  <div class="roster-row">
                    ${avatar}
                    <div>
                      <div class="roster-name">${escapeHtml(p.name)}</div>
                      <div class="roster-meta">${p.pos} • #${p.num}${p.games ? ` • ${p.games} и.` : ''}</div>
                    </div>
                    <div class="roster-stats">${isGoalie ? (p.svPct ? `${p.svPct}%` : '—') : `${p.points ?? ((p.goals || 0) + (p.assists || 0))} (${p.goals || 0}+${p.assists || 0})`}</div>
                  </div>
                `;
          }).join('')}
            </div>
          `;
        };
        tabContent = `
          <div>
            ${group('Вратари', roster?.goalies, true)}
            ${group('Защитники', roster?.defenders)}
            ${group('Нападающие', roster?.forwards)}
          </div>
        `;
      }

      container.innerHTML = `
        <div class="page-enter">
          <div class="team-hero">
            ${teamCrest(team, 64)}
            <div class="team-hero__name">${team.name}</div>
            <div class="team-hero__sub">${team.conferenceLabel || ''} ${team.division ? `• ${team.division}` : ''}</div>
            ${team.arena || team.city ? `<div class="team-hero__sub">${icon('mapPin', 12)} ${team.arena || ''} ${team.city ? `(${team.city})` : ''}</div>` : ''}

            ${standing ? `
              <div class="kpi-grid-4">
                <div class="kpi-mini"><div class="kpi-mini__val kpi-mini__val--accent">${standing.rank}</div><div class="kpi-mini__lbl">Место</div></div>
                <div class="kpi-mini"><div class="kpi-mini__val">${standing.points}</div><div class="kpi-mini__lbl">Очки</div></div>
                <div class="kpi-mini"><div class="kpi-mini__val">${standing.wins}–${standing.losses}</div><div class="kpi-mini__lbl">В–П</div></div>
                <div class="kpi-mini"><div class="kpi-mini__val">${goalDiffText(standing.gf, standing.ga)}</div><div class="kpi-mini__lbl">РШ</div></div>
              </div>
            ` : ''}

            <div class="match-hero__actions" style="width:100%;margin-top:6px;">
              <button type="button" class="btn ${fav ? 'btn--primary' : 'btn--secondary'} btn--sm" style="flex:1;" data-toggle-fav-team="${team.id}" data-refresh-team>
                ${icon('star', 14, { fill: fav ? 'currentColor' : 'none' })} ${fav ? 'В избранном' : 'В избранное'}
              </button>
              <button type="button" class="btn ${alertOn ? 'btn--primary' : 'btn--secondary'} btn--sm" style="flex:1;" data-toggle-alert-team="${team.id}" data-refresh-team>
                ${icon(alertOn ? 'bell' : 'bellOff', 14)} ${alertOn ? 'Увед. вкл' : 'Уведомления'}
              </button>
              <button type="button" class="btn btn--secondary btn--sm" id="team-compare-btn" title="Сравнить клуб">
                ${icon('gitCompare', 15)}
              </button>
            </div>
          </div>

          ${meta.isDemo ? renderDemoBanner(true) : ''}

          <div class="segmented" style="margin:14px 0 12px;">
            <button type="button" class="segmented__btn ${tab === 'overview' ? 'is-active' : ''}" data-td-tab="overview">Обзор и матчи</button>
            <button type="button" class="segmented__btn ${tab === 'roster' ? 'is-active' : ''}" data-td-tab="roster">Состав клуба</button>
          </div>

          ${tabContent}
        </div>
      `;

      container.querySelectorAll('[data-td-tab]').forEach((btn) => {
        btn.addEventListener('click', () => { tab = btn.dataset.tdTab; renderView(); });
      });

      container.querySelector('#team-compare-btn')?.addEventListener('click', () => {
        navigate('tools', { tab: 'compare', compareA: team.id, compareB: String(team.id) === 'WSH' ? 'PIT' : 'WSH' });
      });

      container.querySelectorAll('[data-refresh-team]').forEach((btn) => {
        btn.addEventListener('click', () => setTimeout(renderView, 20));
      });
    };

    renderView();
  } catch (err) {
    container.innerHTML = `<div class="page-enter">${renderErrorState(err.message)}</div>`;
  }
}
