// Fixed 5-tab bottom navigation bar with Lucide icons & glowing green active indicator

import { icon } from '../utils/icons.js';

const TABS = [
  { id: 'home', label: 'Главная', iconName: 'home' },
  { id: 'matches', label: 'Матчи', iconName: 'calendar', showLive: true },
  { id: 'news', label: 'Новости', iconName: 'newspaper' },
  { id: 'tools', label: 'Инструменты', iconName: 'chart' },
  { id: 'profile', label: 'Профиль', iconName: 'user' }
];

function getActiveTab(routeName) {
  if (routeName === 'match') return 'matches';
  if (routeName === 'newsDetail') return 'news';
  if (routeName === 'standings' || routeName === 'team') return 'tools';
  return routeName;
}

export function renderBottomNav(state) {
  const active = getActiveTab(state.route.name);
  return TABS.map((t) => {
    const isActive = active === t.id;
    const liveDot = t.showLive && state.liveCount > 0 ? '<span class="nav-live-dot"></span>' : '';
    return `
      <button type="button" class="nav-item ${isActive ? 'is-active' : ''}" data-nav="${t.id}" aria-current="${isActive ? 'page' : 'false'}">
        <span class="nav-item__icon">
          ${icon(t.iconName, 20, { strokeWidth: isActive ? 2.3 : 1.9 })}
          ${liveDot}
        </span>
        <span>${t.label}</span>
      </button>
    `;
  }).join('');
}
