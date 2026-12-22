// Featured horizontal match card & list match row card (supports real homeTeam/awayTeam objects!)

import { getTeam } from '../data/teams.js';
import { teamCrest } from '../utils/crest.js';
import { icon } from '../utils/icons.js';
import { formatRuDate, statusLabel } from '../utils/format.js';
import { hasMatchAlert, isFavMatch } from '../state/store.js';

function statusBadgeHtml(status) {
  return `<span class="status-badge status-badge--${status}">${statusLabel(status)}</span>`;
}

function resolveTeams(match) {
  return {
    home: match.homeTeam || getTeam(match.homeId),
    away: match.awayTeam || getTeam(match.awayId)
  };
}

export function renderFeaturedMatchCard(match) {
  const { home, away } = resolveTeams(match);
  const fav = isFavMatch(match.id);
  const alertOn = hasMatchAlert(match.id);
  const hasScore = match.status !== 'scheduled';

  return `
    <article class="featured-card ${match.status === 'live' ? 'featured-card--live' : ''}" data-open-match="${match.id}" role="button" tabindex="0">
      <div class="featured-card__top">
        ${statusBadgeHtml(match.status)}
        <span class="featured-card__meta">${formatRuDate(match.date)}</span>
      </div>

      <div class="featured-card__teams">
        <div class="fc-team">
          ${teamCrest(home, 42)}
          <span class="fc-team__name">${home?.name || match.homeId}</span>
          <span class="fc-team__city">${home?.city || ''}</span>
        </div>

        <div class="fc-score">
          <div class="fc-score__nums tabular">${hasScore ? `${match.homeScore} : ${match.awayScore}` : match.time}</div>
          <div class="fc-score__time ${match.status === 'live' ? 'fc-score__time--live' : ''}">
            ${match.status === 'live' ? (match.period || 'В игре') : match.status === 'finished' ? (match.shootout ? 'Итог (Б)' : match.hasOT ? 'Итог (ОТ)' : 'Завершён') : 'МСК'}
          </div>
        </div>

        <div class="fc-team">
          ${teamCrest(away, 42)}
          <span class="fc-team__name">${away?.name || match.awayId}</span>
          <span class="fc-team__city">${away?.city || ''}</span>
        </div>
      </div>

      <div class="featured-card__footer">
        <span class="fc-cta">Статистика ${icon('arrowRight', 14)}</span>
        <div class="mini-action-group">
          <button type="button" class="mini-action ${alertOn ? 'is-alert' : ''}" data-toggle-alert-match="${match.id}" aria-label="Уведомление о матче">
            ${icon(alertOn ? 'bell' : 'bellOff', 14)}
          </button>
          <button type="button" class="mini-action ${fav ? 'is-active' : ''}" data-toggle-fav-match="${match.id}" aria-label="В избранное">
            ${icon('star', 14, { fill: fav ? 'currentColor' : 'none' })}
          </button>
        </div>
      </div>
    </article>
  `;
}

export function renderMatchRowCard(match) {
  const { home, away } = resolveTeams(match);
  const fav = isFavMatch(match.id);
  const alertOn = hasMatchAlert(match.id);
  const hasScore = match.status !== 'scheduled';
  const homeWin = hasScore && match.homeScore > match.awayScore;
  const awayWin = hasScore && match.awayScore > match.homeScore;

  const periodLine = match.periods?.length
    ? match.periods.map((p) => `${p.home}:${p.away}`).join(' • ')
    : '';

  return `
    <article class="match-row-card ${match.status === 'live' ? 'match-row-card--live' : ''}" data-open-match="${match.id}" role="button" tabindex="0">
      <div class="mr-top">
        <div class="mr-league">
          ${statusBadgeHtml(match.status)}
          <span class="truncate">${match.venue || 'КХЛ'}</span>
        </div>
        <div class="mini-action-group">
          <button type="button" class="mini-action ${alertOn ? 'is-alert' : ''}" data-toggle-alert-match="${match.id}" aria-label="Уведомление о матче">
            ${icon(alertOn ? 'bell' : 'bellOff', 13)}
          </button>
          <button type="button" class="mini-action ${fav ? 'is-active' : ''}" data-toggle-fav-match="${match.id}" aria-label="В избранное">
            ${icon('star', 13, { fill: fav ? 'currentColor' : 'none' })}
          </button>
        </div>
      </div>

      <div class="mr-body">
        <div class="mr-teams">
          <div class="mr-team-line">
            ${teamCrest(home, 26)}
            <span class="mr-team-name ${homeWin ? 'is-winner' : awayWin ? 'is-loser' : ''}">${home?.name || match.homeId}</span>
            <span class="mr-score tabular ${!hasScore ? 'is-muted' : match.status === 'live' ? 'is-live' : ''}">${hasScore ? match.homeScore : '–'}</span>
          </div>
          <div class="mr-team-line">
            ${teamCrest(away, 26)}
            <span class="mr-team-name ${awayWin ? 'is-winner' : homeWin ? 'is-loser' : ''}">${away?.name || match.awayId}</span>
            <span class="mr-score tabular ${!hasScore ? 'is-muted' : match.status === 'live' ? 'is-live' : ''}">${hasScore ? match.awayScore : '–'}</span>
          </div>
        </div>

        <div class="mr-side">
          <span class="mr-time tabular">${match.status === 'live' ? 'LIVE' : match.time}</span>
          <span class="mr-sub">${match.status === 'live' ? (match.period || 'В игре') : match.status === 'finished' ? (match.shootout ? 'Б' : match.hasOT ? 'ОТ' : 'Итог') : 'МСК'}</span>
        </div>
      </div>

      ${periodLine ? `
        <div class="mr-periods">
          <span>По периодам: <b class="tabular">${periodLine}</b></span>
          <span style="color:var(--accent);font-weight:700;">Подробнее →</span>
        </div>
      ` : ''}
    </article>
  `;
}
