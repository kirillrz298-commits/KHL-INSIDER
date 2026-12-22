// Страница отдельной новости КХЛ (реальная фотография и текст статьи)

import { getTeam } from '../data/teams.js';
import { teamCrest } from '../utils/crest.js';
import { icon } from '../utils/icons.js';
import { escapeHtml, formatRuFullDate } from '../utils/format.js';
import { shareLink } from '../utils/telegram.js';
import { repository } from '../data/repository.js';
import { renderDemoBanner, renderEmptyState, renderErrorState, renderSkeletonCards } from '../components/States.js';
import { showToast } from '../components/Toast.js';

export async function renderNewsDetailPage(container, params = {}) {
  container.innerHTML = `<div class="page-enter">${renderSkeletonCards(1, 280)}</div>`;

  try {
    const { data: article, meta } = await repository.getNewsById(params.id);
    if (!article) {
      container.innerHTML = renderEmptyState({
        iconName: 'newspaper',
        title: 'Статья не найдена',
        text: 'Возможно, материал был перемещён или удалён.',
        actionLabel: 'К новостям',
        actionAttr: 'data-nav="news"'
      });
      return;
    }

    const related = (article.relatedTeams || []).map((id) => getTeam(id)).filter(Boolean);

    container.innerHTML = `
      <div class="page-enter">
        <article class="card stack-md">
          ${article.image ? `
            <div style="margin:-14px -14px 2px;overflow:hidden;border-radius:19px 19px 0 0;max-height:220px;">
              <img src="${article.image}" alt="${escapeHtml(article.title)}" style="width:100%;height:100%;object-fit:cover;" onerror="this.parentElement.style.display='none';" />
            </div>
          ` : ''}

          <div class="row-between">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <span class="tag tag--accent">${escapeHtml(article.categoryLabel)}</span>
              ${article.source ? `<span class="tag tag--info">${escapeHtml(article.source)}</span>` : ''}
            </div>
            <span style="font-size:11.5px;color:var(--text-secondary);">${article.readMin || 2} мин чтения</span>
          </div>

          <h1 style="font-size:19px;font-weight:800;line-height:1.28;letter-spacing:-0.015em;">
            ${escapeHtml(article.title)}
          </h1>

          <div class="article-meta-bar">
            <span style="font-size:12px;color:var(--text-muted);">${formatRuFullDate(article.date)} ${article.time ? `• ${article.time} МСК` : ''}</span>
            <button type="button" class="btn btn--secondary btn--sm" id="share-article-btn">
              ${icon('share', 14)} Поделиться
            </button>
          </div>

          ${meta.isDemo ? renderDemoBanner(true) : ''}

          <div class="article-body">
            ${(article.body || [article.excerpt]).map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
          </div>

          ${article.externalUrl ? `
            <a class="btn btn--primary btn--sm btn--full" href="${escapeHtml(article.externalUrl)}" target="_blank" rel="noopener noreferrer">
              Читать полностью на ${escapeHtml(article.source || 'источнике')} ${icon('arrowRight', 14)}
            </a>
          ` : ''}

          ${related.length ? `
            <div style="padding-top:12px;border-top:1px solid var(--divider);">
              <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-bottom:8px;">Связанные клубы</div>
              <div class="chips-row hide-scrollbar">
                ${related.map((t) => `
                  <button type="button" class="chip" data-open-team="${t.id}">
                    ${teamCrest(t, 20)} <span>${t.name}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </article>
      </div>
    `;

    container.querySelector('#share-article-btn')?.addEventListener('click', async () => {
      const sentTg = shareLink(article.title);
      if (!sentTg) {
        try {
          await navigator.clipboard.writeText(`${article.title}\n${article.excerpt}`);
          showToast('Ссылка и заголовок скопированы', 'success');
        } catch {
          showToast('Готово к отправке в Telegram', 'success');
        }
      }
    });
  } catch (err) {
    container.innerHTML = `<div class="page-enter">${renderErrorState(err.message)}</div>`;
  }
}
