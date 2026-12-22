// Live REST API Adapter connecting to KHL IQ server (/api/*)

const cache = new Map();

export class KhlApiAdapter {
  constructor(config) {
    this.baseUrl = (config.baseUrl || '').replace(/\/+$/, '');
    this.apiKey = config.apiKey || '';
    this.timeoutMs = config.timeoutMs || 12000;
  }

  async _fetch(path, { ttlMs = 10000, skipCache = false } = {}) {
    if (!this.baseUrl) {
      throw new Error('URL сервера API не настроен. Укажите его в разделе «Профиль → Источник данных».');
    }

    const url = `${this.baseUrl}${path}`;
    const now = Date.now();
    if (!skipCache && ttlMs > 0 && cache.has(url)) {
      const entry = cache.get(url);
      if (now - entry.ts < ttlMs) return entry.data;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const headers = { Accept: 'application/json' };
      if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;

      const res = await fetch(url, { headers, signal: controller.signal });
      if (!res.ok) {
        let detail = '';
        try {
          const j = await res.json();
          if (j?.error) detail = `: ${j.error}`;
        } catch {
          // ignore
        }
        throw new Error(`Ошибка сервера API (HTTP ${res.status})${detail}`);
      }
      const data = await res.json();
      if (ttlMs > 0) cache.set(url, { ts: now, data });
      return data;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Превышено время ожидания ответа от сервера КХЛ.');
      }
      throw new Error(err.message || 'Не удалось получить актуальные данные КХЛ.');
    } finally {
      clearTimeout(timer);
    }
  }

  healthCheck() {
    return this._fetch('/api/health', { skipCache: true, ttlMs: 0 });
  }

  getTeams() {
    return this._fetch('/api/teams', { ttlMs: 300000 });
  }

  getLive() {
    return this._fetch('/api/live', { skipCache: true, ttlMs: 0 });
  }

  getMatches(dateKey, { skipCache = false } = {}) {
    const q = dateKey ? `?date=${encodeURIComponent(dateKey)}` : '';
    return this._fetch(`/api/matches${q}`, { ttlMs: 8000, skipCache });
  }

  getMatchById(id, { skipCache = false } = {}) {
    return this._fetch(`/api/matches/${encodeURIComponent(id)}`, { ttlMs: 5000, skipCache });
  }

  getStandings(season = '2026-2027') {
    return this._fetch(`/api/standings?season=${encodeURIComponent(season)}`, { ttlMs: 60000 });
  }

  getPlayers() {
    return this._fetch('/api/players', { ttlMs: 120000 });
  }

  getNews() {
    return this._fetch('/api/news', { ttlMs: 180000 });
  }

  getTeamDetail(teamId, season = '2026-2027') {
    return this._fetch(`/api/teams/${encodeURIComponent(teamId)}?season=${encodeURIComponent(season)}`, { ttlMs: 30000 });
  }

  getH2H(teamAId, teamBId) {
    return this._fetch(`/api/h2h?teamA=${encodeURIComponent(teamAId)}&teamB=${encodeURIComponent(teamBId)}`, { ttlMs: 60000 });
  }
}

export function clearApiCache() {
  cache.clear();
}
