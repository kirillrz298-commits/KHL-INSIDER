// Lightweight crisp SVG chart components for KHL IQ analytics

export function renderStatBar({ label, home, away, suffix = '', decimals = 0, higherIsBetter = true }) {
  const h = Number(home) || 0;
  const a = Number(away) || 0;
  const max = Math.max(h, a, 1);
  const hPct = Math.max(6, Math.round((h / max) * 100));
  const aPct = Math.max(6, Math.round((a / max) * 100));
  const fmt = (v) => (decimals > 0 ? v.toFixed(decimals) : Math.round(v)) + suffix;
  const hLead = higherIsBetter ? h > a : h < a;
  const aLead = higherIsBetter ? a > h : a < h;

  return `
    <div class="stat-row">
      <div class="stat-row__labels">
        <span class="stat-row__val stat-row__val--home ${hLead ? 'is-leading' : ''}">${fmt(h)}</span>
        <span class="stat-row__name">${label}</span>
        <span class="stat-row__val stat-row__val--away ${aLead ? 'is-leading' : ''}">${fmt(a)}</span>
      </div>
      <div class="stat-row__bars">
        <div class="stat-bar-track stat-bar-track--left">
          <div class="stat-bar-fill ${hLead ? 'stat-bar-fill--home' : 'stat-bar-fill--muted'}" style="width:${hPct}%"></div>
        </div>
        <div class="stat-bar-track">
          <div class="stat-bar-fill ${aLead ? 'stat-bar-fill--away' : 'stat-bar-fill--muted'}" style="width:${aPct}%"></div>
        </div>
      </div>
    </div>
  `;
}

// 5-axis SVG Radar Chart for Team Comparison
export function renderRadarChart(metrics, teamAName, teamBName) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 86;
  const n = metrics.length;
  const angleStep = (Math.PI * 2) / n;

  const pointAt = (idx, ratio) => {
    const angle = -Math.PI / 2 + idx * angleStep;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio];
  };

  const rings = [0.25, 0.5, 0.75, 1].map((r) => {
    const pts = metrics.map((_, i) => pointAt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="rgba(146,153,168,0.18)" stroke-width="1"/>`;
  }).join('');

  const axes = metrics.map((m, i) => {
    const [x, y] = pointAt(i, 1);
    const [lx, ly] = pointAt(i, 1.24);
    const anchor = lx < cx - 10 ? 'end' : lx > cx + 10 ? 'start' : 'middle';
    return `
      <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(146,153,168,0.16)" stroke-width="1"/>
      <text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" fill="#9299A8" font-size="10.5" font-weight="600" text-anchor="${anchor}">${m.label}</text>
    `;
  }).join('');

  const polyA = metrics.map((m, i) => pointAt(i, Math.min(1, Math.max(0.18, m.aNorm))).map((v) => v.toFixed(1)).join(',')).join(' ');
  const polyB = metrics.map((m, i) => pointAt(i, Math.min(1, Math.max(0.18, m.bNorm))).map((v) => v.toFixed(1)).join(',')).join(' ');

  return `
    <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
      <svg width="100%" viewBox="0 0 ${size} ${size}" style="max-width:270px;overflow:visible;">
        ${rings}
        ${axes}
        <polygon points="${polyB}" fill="rgba(77,163,255,0.20)" stroke="#4DA3FF" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="${polyA}" fill="rgba(0,232,121,0.22)" stroke="#00E879" stroke-width="2.2" stroke-linejoin="round"/>
      </svg>
      <div style="display:flex;gap:16px;font-size:11.5px;font-weight:700;">
        <span style="display:inline-flex;align-items:center;gap:6px;color:var(--text-primary);">
          <i style="width:10px;height:10px;border-radius:3px;background:#00E879;display:inline-block;"></i>${teamAName}
        </span>
        <span style="display:inline-flex;align-items:center;gap:6px;color:var(--text-primary);">
          <i style="width:10px;height:10px;border-radius:3px;background:#4DA3FF;display:inline-block;"></i>${teamBName}
        </span>
      </div>
    </div>
  `;
}

// Match Momentum / Pressure Flow SVG Chart by Period
export function renderMomentumChart(points, homeAbbr, awayAbbr) {
  const w = 320;
  const h = 112;
  const mid = h / 2;
  const step = w / Math.max(1, points.length - 1);

  const bars = points.map((val, i) => {
    const x = i * step;
    const barW = Math.max(5, step * 0.68);
    const mag = Math.min(44, Math.abs(val) * 0.44);
    const y = val >= 0 ? mid - mag : mid;
    const color = val >= 0 ? '#00E879' : '#4DA3FF';
    return `<rect x="${(x - barW / 2 + 6).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(3, mag).toFixed(1)}" rx="2.5" fill="${color}" opacity="0.86"/>`;
  }).join('');

  return `
    <div style="display:flex;flex-direction:column;gap:6px;">
      <div class="row-between" style="font-size:10.5px;font-weight:700;color:var(--text-muted);">
        <span style="color:var(--accent);">${homeAbbr} ▲</span>
        <span>Индекс давления (по отрезкам)</span>
        <span style="color:#4DA3FF;">▼ ${awayAbbr}</span>
      </div>
      <svg width="100%" viewBox="0 0 ${w + 12} ${h}" style="background:var(--bg-secondary);border-radius:12px;border:1px solid var(--border);padding:4px 0;">
        <line x1="0" y1="${mid}" x2="${w + 12}" y2="${mid}" stroke="rgba(146,153,168,0.28)" stroke-dasharray="3 3"/>
        <line x1="${(w + 12) / 3}" y1="8" x2="${(w + 12) / 3}" y2="${h - 8}" stroke="rgba(146,153,168,0.16)"/>
        <line x1="${((w + 12) * 2) / 3}" y1="8" x2="${((w + 12) * 2) / 3}" y2="${h - 8}" stroke="rgba(146,153,168,0.16)"/>
        ${bars}
        <text x="${(w + 12) / 6}" y="${h - 4}" fill="#646B7A" font-size="9" font-weight="700" text-anchor="middle">1П</text>
        <text x="${(w + 12) / 2}" y="${h - 4}" fill="#646B7A" font-size="9" font-weight="700" text-anchor="middle">2П</text>
        <text x="${((w + 12) * 5) / 6}" y="${h - 4}" fill="#646B7A" font-size="9" font-weight="700" text-anchor="middle">3П</text>
      </svg>
    </div>
  `;
}

// Period Shots mini grouped bar chart
export function renderShotsByPeriodChart(periods, homeAbbr, awayAbbr) {
  const maxShots = Math.max(...periods.flatMap((p) => [p.homeShots || 0, p.awayShots || 0]), 12);
  const rows = periods.map((p) => {
    const hPct = Math.round(((p.homeShots || 0) / maxShots) * 100);
    const aPct = Math.round(((p.awayShots || 0) / maxShots) * 100);
    return `
      <div style="display:flex;flex-direction:column;gap:5px;flex:1;align-items:center;">
        <div style="display:flex;align-items:flex-end;gap:5px;height:68px;width:100%;justify-content:center;">
          <div style="display:flex;flex-direction:column;align-items:center;gap:2px;height:100%;justify-content:flex-end;">
            <span style="font-size:10px;font-weight:700;color:var(--accent);">${p.homeShots || 0}</span>
            <div style="width:16px;height:${Math.max(8, hPct * 0.56)}px;background:var(--accent);border-radius:4px 4px 2px 2px;"></div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:2px;height:100%;justify-content:flex-end;">
            <span style="font-size:10px;font-weight:700;color:#4DA3FF;">${p.awayShots || 0}</span>
            <div style="width:16px;height:${Math.max(8, aPct * 0.56)}px;background:#4DA3FF;border-radius:4px 4px 2px 2px;"></div>
          </div>
        </div>
        <span style="font-size:10.5px;font-weight:700;color:var(--text-secondary);">${p.label}</span>
      </div>
    `;
  }).join('');

  return `
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div class="row-between" style="font-size:11px;color:var(--text-muted);font-weight:600;">
        <span>Броски в створ по периодам</span>
        <span><b style="color:var(--accent);">${homeAbbr}</b> / <b style="color:#4DA3FF;">${awayAbbr}</b></span>
      </div>
      <div style="display:flex;gap:10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:12px;padding:12px 10px 8px;">
        ${rows}
      </div>
    </div>
  `;
}

// Form Pills HTML
export function renderFormPills(form = []) {
  return `<div class="form-pills">${form.slice(0, 5).map((r) => {
    const code = r.toUpperCase();
    const cls = code === 'В' || code === 'W' ? 'w' : code === 'ОТ' || code === 'OT' ? 'ot' : 'l';
    const label = code === 'W' ? 'В' : code === 'L' ? 'П' : code === 'OT' ? 'О' : code === 'ОТ' ? 'О' : code;
    return `<span class="form-pill form-pill--${cls}" title="${code === 'В' || code === 'W' ? 'Победа' : code === 'ОТ' || code === 'OT' ? 'Овертайм/Буллиты' : 'Поражение'}">${label}</span>`;
  }).join('')}</div>`;
}
