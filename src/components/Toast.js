// Toast notification helper

import { icon } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';

export function showToast(message, type = 'success', durationMs = 2400) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  const iconName = type === 'error' ? 'alert' : type === 'warn' ? 'info' : 'check';
  el.innerHTML = `<span class="toast__icon">${icon(iconName, 16)}</span><span>${escapeHtml(message)}</span>`;
  root.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    el.style.transition = 'opacity 180ms, transform 180ms';
    setTimeout(() => el.remove(), 200);
  }, durationMs);
}
