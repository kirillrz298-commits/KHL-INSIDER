// Главная страница — KHL IQ (реальные данные КХЛ в реальном времени)

import { icon } from '../utils/icons.js';
import { teamCrest } from '../utils/crest.js';
import { escapeHtml, formatRuDate, goalDiffText, statusLabel } from '../utils/format.js';
import { getTeam } from '../data/teams.js';
import { renderFeaturedMatchCard } from '../components/MatchCard.js';
import { renderDemoBanner, renderEmptyState, renderErrorState, renderSkeletonCards } from '../components/States.js';
import { repository } from '../data/repository.js';
import { state, navigate, hasTeamAlert, hasMatchAlert } from '../state/store.js';

const HOME_TOOLS = [
  { id: 'avg', title: 'Статистика команд', desc: 'Средние шайбы, очки и разница', iconName: 'barChart', tone: '' },
  { id: 'insights', title: 'Аналитика матчей', desc: 'Сравнение позиций и темпа игр', iconName: 'sparkles', tone: 'tool-card__icon--blue' },
  { id: 'compare', title: 'Сравнение команд', desc: 'Радар-график и дуэль метрик', iconName: 'gitCompare', tone: 'tool-card__icon--violet' },
  { id: 'players', title: 'Лидеры сезона', desc: 'Бомбардиры, снайперы и вратари', iconName: 'users', tone: 'tool-card__icon--warn' },
  { id: 'h2h', title: 'История встреч', desc: 'Очные матчи клубов НХЛ', iconName: 'history', tone: 'tool-card__icon--live' },
  { id: 'standings', title: 'Турнирная таблица', desc: 'Восточная и Западная конференции', iconName: 'trophy', tone: '' }
];

export async function renderHomePage(container, _params = {}, opts = {}) {
  if (!opts.silent) {
    container.innerHTML = `
      <div class="page-enter">
        <button type="button" class="search-trigger" data-action="open-search">
          ${icon('search', 17)}
          <span class="search-trigger__hint">Поиск матчей, команд, игроков и новостей</span>
          <span class="search-trigger__kbd">НХЛ</span>
        </button>
        ${renderSkeletonCards(1, 168)}
        <div style="margin-top:14px;">${renderSkeletonCards(2, 82)}</div>
      </div>
    `;
  }

  try {
    const { data, meta } = await repository.getHomeBundle(state.standingsFilter.season);
    const liveMatches = (data.matches || []).filter((m) => m.status === 'live');
    const scheduledToday = (data.matches || []).filter((m) => m.status === 'scheduled');
    const finishedRecent = (data.matches || []).filter((m) => m.status === 'finished');
    state.liveCount = liveMatches.length;

    // Show LIVE matches first, then upcoming real matches, then recent finished
    const featured = [...liveMatches, ...scheduledToday, ...finishedRecent].slice(0, 8);

    const favTeamIds = state.favorites.teams.map(String);
    const favMatchIds = state.favorites.matches.map(String);
    const favMatches = (data.matches || []).filter(
      (m) => favMatchIds.includes(String(m.id)) || favTeamIds.includes(String(m.homeId)) || favTeamIds.includes(String(m.awayId))
    ).slice(0, 4);

    const westTop = (data.standings?.east || data.standings?.west || []).slice(0, 4);
    const latestNews = (data.news || []).slice(0, 2);

    container.innerHTML = `
      <div class="page-enter">
        <button type="button" class="search-trigger" data-action="open-search">
          ${icon('search', 17)}
          <span class="search-trigger__hint">Поиск матчей, команд, игроков и новостей</span>
          <span class="search-trigger__kbd">⌘K</span>
        </button>

        <div class="arena-banner">
          <div>
            <div class="arena-banner__kicker">${liveMatches.length ? `● ${liveMatches.length} LIVE сейчас` : 'Сезон НХЛ 2026/27'}</div>
            <div class="arena-banner__title">NHL Match Center</div>
            <div class="arena-banner__sub">${liveMatches.length ? 'Счёт и события обновляются онлайн' : 'NHL.com • ESPN • CBS • Sportsnet'}</div>
          </div>
          <button type="button" class="arena-banner__cta" data-nav="matches">Матчи</button>
        </div>

        ${renderDemoBanner(meta.isDemo, { liveCount: liveMatches.length, updatedAt: meta.updatedAt })}

        <!-- Главные матчи (строго реальные!) -->
        <section class="section">
          <div class="section-header">
            <h2 class="section-title">
              <span class="section-title__icon">${icon('flame', 18)}</span>
              ${liveMatches.length ? 'Матчи LIVE и ближайшие' : 'Ближайшие и недавние матчи'}
              ${liveMatches.length ? `<span class="tag tag--live">${liveMatches.length} LIVE</span>` : ''}
            </h2>
            <button type="button" class="section-link" data-nav="matches">Все ${icon('chevronRight', 15)}</button>
          </div>

          ${featured.length ? `
            <div class="featured-rail hide-scrollbar">
              ${featured.map((m) => renderFeaturedMatchCard(m)).join('')}
            </div>
          ` : renderEmptyState({
            iconName: 'calendar',
            title: 'Сейчас матчей нет',
            text: 'В указанном диапазоне игр НХЛ не найдено. Проверьте расписание в разделе «Матчи».'
          })}
        </section>

        <!-- Инструменты (6 карточек) -->
        <section class="section">
          <div class="section-header">
            <h2 class="section-title">
              <span class="section-title__icon">${icon('zap', 18)}</span>
              Инструменты
            </h2>
            <button type="button" class="section-link" data-nav="tools">Открыть ${icon('chevronRight', 15)}</button>
          </div>

          <div class="tools-grid">
            ${HOME_TOOLS.map((tool) => `
              <button type="button" class="tool-card" data-home-tool="${tool.id}">
                <span class="tool-card__icon ${tool.tone}">${icon(tool.iconName, 19)}</span>
                <span class="tool-card__arrow">${icon('chevronRight', 16)}</span>
                <span class="tool-card__title">${tool.title}</span>
                <span class="tool-card__desc">${tool.desc}</span>
              </button>
            `).join('')}
          </div>
        </section>

        <!-- Избранное -->
        <section class="section">
          <div class="section-header">
            <h2 class="section-title">
              <span class="section-title__icon">${icon('star', 18)}</span>
              Избранное
            </h2>
            <button type="button" class="section-link" data-action="open-fav-picker">Изменить ${icon('chevronRight', 15)}</button>
          </div>

          <div class="favorites-rail hide-scrollbar">
            ${favTeamIds.map((id) => {
              const t = getTeam(id);
              if (!t) return '';
              const alertOn = hasTeamAlert(id);
              return `
                <button type="button" class="fav-team-chip" data-open-team="${id}">
                  ${teamCrest(t, 34)}
                  <span class="fav-team-chip__name">${t.name}</span>
                  <span class="fav-team-chip__sub" style="color:${alertOn ? 'var(--accent)' : 'var(--text-muted)'};">
                    ${alertOn ? '● Увед. вкл' : (t.city || '')}
                  </span>
                </button>
              `;
            }).join('')}
            <button type="button" class="fav-add-chip" data-action="open-fav-picker">
              ${icon('plus', 20)}
              <span>Добавить</span>
            </button>
          </div>

          ${favMatches.length ? `
            <div class="fav-matches-list">
              ${favMatches.map((m) => {
                const h = m.homeTeam || getTeam(m.homeId);
                const a = m.awayTeam || getTeam(m.awayId);
                const alertOn = hasMatchAlert(m.id);
                const score = m.status === 'scheduled' ? m.time : `${m.homeScore}:${m.awayScore}`;
                return `
                  <div class="fav-match-mini" data-open-match="${m.id}" role="button" tabindex="0">
                    <div class="fav-match-mini__left">
                      <div class="fav-match-mini__teams">${h?.name || ''} — ${a?.name || ''}</div>
                      <div class="fav-match-mini__meta">${formatRuDate(m.date)} • ${statusLabel(m.status)} ${m.status === 'live' ? `• ${m.period}` : ''}</div>
                    </div>
                    <span class="tag ${m.status === 'live' ? 'tag--live' : 'tag--accent'} tabular">${score}</span>
                    <button type="button" class="mini-action ${alertOn ? 'is-alert' : ''}" data-toggle-alert-match="${m.id}" aria-label="Уведомление о начале">
                      ${icon(alertOn ? 'bell' : 'bellOff', 13)}
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        </section>

        <!-- Превью таблицы -->
        <section class="section">
          <div class="section-header">
            <h2 class="section-title">
              <span class="section-title__icon">${icon('trophy', 18)}</span>
              Восток • Топ-4
            </h2>
            <button type="button" class="section-link" data-nav="standings">Таблица ${icon('chevronRight', 15)}</button>
          </div>
          <div class="card" style="padding:8px 12px;">
            <table class="mini-table">
              <thead>
                <tr>
                  <th style="width:24px;">#</th>
                  <th>Клуб</th>
                  <th class="num">И</th>
                  <th class="num">РШ</th>
                  <th class="num">О</th>
                </tr>
              </thead>
              <tbody>
                ${westTop.map((row) => {
                  const t = getTeam(row.teamId) || { id: row.teamId, name: row.teamName, logoUrl: row.logoUrl };
                  return `
                    <tr data-open-team="${row.teamId}" style="cursor:pointer;">
                      <td style="font-weight:800;color:var(--accent);">${row.rank}</td>
                      <td>
                        <span style="display:flex;align-items:center;gap:8px;font-weight:700;">
                          ${teamCrest(t, 24)}
                          <span class="truncate">${t.name || row.teamName}</span>
                        </span>
                      </td>
                      <td class="num">${row.games}</td>
                      <td class="num">${goalDiffText(row.gf, row.ga)}</td>
                      <td class="num pts">${row.points}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>

        <!-- Последние новости -->
        ${latestNews.length ? `
          <section class="section">
            <div class="section-header">
              <h2 class="section-title">
                <span class="section-title__icon">${icon('newspaper', 18)}</span>
                Свежие новости НХЛ
              </h2>
              <button type="button" class="section-link" data-nav="news">Все ${icon('chevronRight', 15)}</button>
            </div>
            <div class="stack-sm">
              ${latestNews.map((n) => `
                <article class="news-card card--interactive" data-open-news="${n.id}" role="button" tabindex="0">
                  <div class="news-card__meta">
                    <span class="tag tag--accent">${escapeHtml(n.categoryLabel)}</span>
                    <span>${n.source ? `<b>${escapeHtml(n.source)}</b> • ` : ''}${formatRuDate(n.date)} ${n.time ? `• ${n.time}` : ''}</span>
                  </div>
                  <div class="news-card__title">${escapeHtml(n.title)}</div>
                </article>
              `).join('')}
            </div>
          </section>
        ` : ''}
      </div>
    `;

    container.querySelectorAll('[data-home-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.homeTool;
        if (id === 'standings') navigate('standings');
        else navigate('tools', { tab: id });
      });
    });
  } catch (err) {
    if (!opts.silent) {
      container.innerHTML = `<div class="page-enter">${renderErrorState(err.message)}</div>`;
    }
  }
}
