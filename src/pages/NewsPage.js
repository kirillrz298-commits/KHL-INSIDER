// Раздел «Новости» — реальные новости КХЛ

import { icon } from '../utils/icons.js';
import { escapeHtml, formatRuDate } from '../utils/format.js';
import { repository } from '../data/repository.js';
import { renderDemoBanner, renderEmptyState, renderErrorState, renderSkeletonCards } from '../components/States.js';
import { state } from '../state/store.js';

const CATEGORIES = [
  { id: 'all', label: 'Все' },
  { id: 'nhl', label: 'Новости НХЛ' },
  { id: 'transfers', label: 'Обмены и контракты' },
  { id: 'injuries', label: 'Травмы' },
  { id: 'interviews', label: 'Интервью' },
  { id: 'reviews', label: 'Обзоры' }
];

export async function renderNewsPage(container) {
  container.innerHTML = `<div class="page-enter">${renderSkeletonCards(1, 150)}<div style="margin-top:10px;">${renderSkeletonCards(3, 92)}</div></div>`;

  try {
    const { data: articles, meta } = await repository.getNews();

    const renderView = () => {
      const cat = state.newsFilter.category;
      const filtered = cat === 'all' ? articles : articles.filter((a) => a.category === cat);
      const hero = filtered.find((a) => a.featured) || filtered[0];
      const rest = hero ? filtered.filter((a) => a.id !== hero.id) : [];

      container.innerHTML = `
        <div class="page-enter">
          <div class="row-between" style="margin-bottom:10px;">
            <h1 class="section-title" style="font-size:19px;">Новости НХЛ</h1>
            <span class="tag">${filtered.length} мат.</span>
          </div>

          <div class="chips-row hide-scrollbar" style="margin-bottom:12px;">
            ${CATEGORIES.map((c) => `
              <button type="button" class="chip ${cat === c.id ? 'is-active' : ''}" data-n-cat="${c.id}">${c.label}</button>
            `).join('')}
          </div>

          ${meta.isDemo ? renderDemoBanner(true) : ''}

          <div style="margin-top:12px;">
            ${hero ? `
              <article class="news-hero card--interactive" data-open-news="${hero.id}" role="button" tabindex="0">
                ${hero.image ? `<img src="${hero.image}" alt="" style="width:100%;height:145px;object-fit:cover;border-radius:14px;margin-bottom:4px;" onerror="this.style.display='none';" />` : ''}
                <div class="row-between">
                  <span class="tag tag--accent">${escapeHtml(hero.categoryLabel)}</span>
                  <span style="font-size:11px;color:var(--text-secondary);">${hero.source ? `<b>${escapeHtml(hero.source)}</b> • ` : ''}${formatRuDate(hero.date)} • ${hero.readMin || 2} мин</span>
                </div>
                <h2 class="news-hero__title">${escapeHtml(hero.title)}</h2>
                <p class="news-hero__excerpt">${escapeHtml(hero.excerpt)}</p>
                <span class="fc-cta">Читать полностью ${icon('arrowRight', 14)}</span>
              </article>

              <div class="news-list">
                ${rest.map((n) => `
                  <article class="news-card card--interactive" data-open-news="${n.id}" role="button" tabindex="0">
                    <div class="news-card__meta">
                      <span class="tag">${escapeHtml(n.categoryLabel)}</span>
                      <span>${n.source ? `<b>${escapeHtml(n.source)}</b> • ` : ''}${formatRuDate(n.date)} ${n.time ? `• ${n.time}` : ''}</span>
                    </div>
                    <h3 class="news-card__title">${escapeHtml(n.title)}</h3>
                    <p class="news-card__excerpt">${escapeHtml(n.excerpt)}</p>
                  </article>
                `).join('')}
              </div>
            ` : renderEmptyState({
              iconName: 'newspaper',
              title: 'В этой рубрике пока пусто',
              text: 'Выберите другую категорию новостей.',
              actionLabel: 'Показать все новости',
              actionAttr: 'data-n-reset'
            })}
          </div>
        </div>
      `;

      container.querySelectorAll('[data-n-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.newsFilter.category = btn.dataset.nCat;
          renderView();
        });
      });

      container.querySelector('[data-n-reset]')?.addEventListener('click', () => {
        state.newsFilter.category = 'all';
        renderView();
      });
    };

    renderView();
  } catch (err) {
    container.innerHTML = `<div class="page-enter">${renderErrorState(err.message)}</div>`;
  }
}
