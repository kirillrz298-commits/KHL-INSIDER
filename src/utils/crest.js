// Official NHL SVG club logo with crisp geometric SVG shield fallback

export function teamCrest(team, size = 36) {
  if (!team) {
    return `<span class="team-crest" style="width:${size}px;height:${size}px;border-radius:10px;background:#191D2A;font-size:10px;font-weight:800;">?</span>`;
  }

  const name = team.name || 'NHL';
  if (team.logoUrl) {
    const pad = size >= 40 ? 2 : 1;
    return `<span class="team-crest" style="width:${size}px;height:${size}px;padding:${pad}px;" title="${name}">
      <img src="${team.logoUrl}" alt="${name}" loading="lazy" style="width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 2px 6px rgba(0,0,0,0.28));" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" />
      <svg style="display:none;" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <path d="M24 3L42 10V23.5C42 33.8 34.2 41.2 24 45C13.8 41.2 6 33.8 6 23.5V10L24 3Z" fill="#1D2335" stroke="#FF5A36" stroke-width="2.2"/>
        <text x="24" y="29" text-anchor="middle" fill="#FFFFFF" font-family="Inter, sans-serif" font-weight="800" font-size="12">${(team.abbr || name.slice(0, 3)).toUpperCase()}</text>
      </svg>
    </span>`;
  }

  const c1 = team.colors?.[0] || '#1E293B';
  const c2 = team.colors?.[1] || '#FF5A36';
  const abbr = (team.abbr || name.slice(0, 3) || 'NHL').toUpperCase();
  const fontSize = abbr.length >= 4 ? 12 : abbr.length === 3 ? 13.5 : 16;
  const uid = `cr_${String(team.id).replace(/[^a-zA-Z0-9]/g, '')}_${size}`;

  return `<span class="team-crest" style="width:${size}px;height:${size}px;" title="${name}">
    <svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="#0B0E17"/>
        </linearGradient>
      </defs>
      <path d="M24 3L42 10V23.5C42 33.8 34.2 41.2 24 45C13.8 41.2 6 33.8 6 23.5V10L24 3Z" fill="url(#${uid})" stroke="${c2}" stroke-width="2.2"/>
      <text x="24" y="29" text-anchor="middle" fill="#FFFFFF" font-family="Inter, sans-serif" font-weight="800" font-size="${fontSize}" letter-spacing="-0.02em">${abbr}</text>
      <circle cx="24" cy="36" r="1.8" fill="${c2}"/>
    </svg>
  </span>`;
}
