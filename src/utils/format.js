// Date, Russian text formatting & safe HTML escaping

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getDateKey(offsetDays = 0, baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatRuDate(dateKey) {
  if (!dateKey) return '';
  const today = getDateKey(0);
  const yesterday = getDateKey(-1);
  const tomorrow = getDateKey(1);
  if (dateKey === today) return 'Сегодня';
  if (dateKey === yesterday) return 'Вчера';
  if (dateKey === tomorrow) return 'Завтра';

  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

export function formatRuFullDate(dateKey) {
  if (!dateKey) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' });
}

export function pluralize(n, one, few, many) {
  const abs = Math.abs(n) % 100;
  const n1 = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (n1 > 1 && n1 < 5) return few;
  if (n1 === 1) return one;
  return many;
}

export function goalDiffText(gf, ga) {
  const diff = gf - ga;
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export function statusLabel(status) {
  switch (status) {
    case 'live': return 'LIVE';
    case 'finished': return 'ЗАВЕРШЁН';
    case 'scheduled': return 'СКОРО';
    default: return status;
  }
}
