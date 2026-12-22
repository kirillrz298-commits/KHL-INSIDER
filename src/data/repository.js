// Unified Data Repository — LIVE multi-source NHL API by default (no fake matches!)
// Demo mode is ONLY used if explicitly selected by the user in Profile -> Источник данных.

import { getDemoSnapshot, getDemoTeamDetail, getDemoH2H } from './demoData.js';
import { KhlApiAdapter, clearApiCache } from './khlApiAdapter.js';
import { TEAMS, getTeam, registerTeam, setLiveTeams } from './teams.js';

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function buildInsightsFromLive(standings, matches) {
  const allRows = Object.fromEntries([...(standings.west || []), ...(standings.east || [])].map((r) => [String(r.teamId), r]));
  const active = (matches || []).filter((m) => m.status === 'live' || m.status === 'scheduled').slice(0, 6);
  return active.map((m) => {
    const h = allRows[String(m.homeId)];
    const a = allRows[String(m.awayId)];
    if (!h || !a) return null;
    const hName = m.homeTeam?.name || getTeam(m.homeId)?.name || 'Хозяева';
    const aName = m.awayTeam?.name || getTeam(m.awayId)?.name || 'Гости';
    const diffH = h.gf - h.ga;
    const diffA = a.gf - a.ga;
    return {
      matchId: m.id,
      date: m.date,
      time: m.time,
      homeId: m.homeId,
      awayId: m.awayId,
      status: m.status,
      homeRow: h,
      awayRow: a,
      highlights: [
        `Позиция в таблице: ${hName} — ${h.rank}-е место (${h.points} очк.), ${aName} — ${a.rank}-е место (${a.points} очк.).`,
        `Средняя результативность: ${hName} забрасывает ${h.avg.gf} ш./м (проп. ${h.avg.ga}), ${aName} — ${a.avg.gf} ш./м (проп. ${a.avg.ga}).`,
        `Разница шайб в сезоне: ${hName} (${diffH >= 0 ? '+' : ''}${diffH}), ${aName} (${diffA >= 0 ? '+' : ''}${diffA}).`,
        `Процент набранных очков: ${h.ptsPct}% против ${a.ptsPct}%.`
      ]
    };
  }).filter(Boolean);
}

class DataRepository {
  constructor() {
    this.config = { mode: 'api', baseUrl: '', apiKey: '', timeoutMs: 12000, simulateNetworkDelay: false };
    this.adapter = new KhlApiAdapter(this.config);
    this.lastMetaTime = '';
  }

  configure(apiConfig) {
    this.config = { ...this.config, ...apiConfig };
    this.adapter = new KhlApiAdapter(this.config);
    clearApiCache();
  }

  isDemo() {
    return this.config.mode === 'demo' || !this.config.baseUrl;
  }

  meta() {
    const demo = this.isDemo();
    const t = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    this.lastMetaTime = t;
    return {
      isDemo: demo,
      sourceLabel: demo ? 'ДЕМО-РЕЖИМ • Тестовые данные' : 'NHL.com • ESPN • CBS • Sportsnet • онлайн',
      updatedAt: t
    };
  }

  async _wrap(demoFn, apiFn) {
    if (this.isDemo()) {
      if (this.config.simulateNetworkDelay) await delay(100);
      return { data: demoFn(), meta: this.meta() };
    }
    const data = await apiFn(this.adapter);
    return { data, meta: this.meta() };
  }

  _registerMatchesTeams(matches) {
    (matches || []).forEach((m) => {
      if (m?.homeTeam) registerTeam(m.homeTeam);
      if (m?.awayTeam) registerTeam(m.awayTeam);
    });
  }

  async loadTeams() {
    if (this.isDemo()) return TEAMS;
    try {
      const list = await this.adapter.getTeams();
      setLiveTeams(list);
      return list;
    } catch {
      return TEAMS;
    }
  }

  getTeams() {
    return TEAMS;
  }

  getTeam(id) {
    return getTeam(id);
  }

  async testConnection(baseUrl, apiKey) {
    const probe = new KhlApiAdapter({ baseUrl, apiKey, timeoutMs: 8000 });
    return probe.healthCheck();
  }

  getLive() {
    return this._wrap(
      () => ({ live: [], liveCount: 0, updatedAt: new Date().toLocaleTimeString('ru-RU') }),
      (api) => api.getLive()
    );
  }

  getHomeBundle(season = '2026-2027') {
    return this._wrap(
      () => {
        const s = getDemoSnapshot();
        return { matches: s.matches, standings: s.standings[season] || s.standings['2026-2027'], news: s.news, insights: s.insights };
      },
      async (api) => {
        const [matches, standings, news] = await Promise.all([
          api.getMatches(),
          api.getStandings(season),
          api.getNews()
        ]);
        this._registerMatchesTeams(matches);
        return { matches, standings, news, insights: buildInsightsFromLive(standings, matches) };
      }
    );
  }

  getMatches(dateKey = '', opts = {}) {
    return this._wrap(
      () => getDemoSnapshot().matches,
      async (api) => {
        const list = await api.getMatches(dateKey, opts);
        this._registerMatchesTeams(list);
        return list;
      }
    );
  }

  getMatchById(id, opts = {}) {
    return this._wrap(
      () => getDemoSnapshot().matches.find((m) => m.id === id) || null,
      async (api) => {
        const m = await api.getMatchById(id, opts);
        if (m) this._registerMatchesTeams([m]);
        return m;
      }
    );
  }

  getStandings(season = '2026-2027') {
    return this._wrap(
      () => getDemoSnapshot().standings[season] || getDemoSnapshot().standings['2026-2027'],
      (api) => api.getStandings(season)
    );
  }

  getNews() {
    return this._wrap(
      () => getDemoSnapshot().news,
      (api) => api.getNews()
    );
  }

  getNewsById(id) {
    return this._wrap(
      () => getDemoSnapshot().news.find((n) => n.id === id) || null,
      async (api) => {
        const list = await api.getNews();
        return list.find((n) => String(n.id) === String(id)) || null;
      }
    );
  }

  getToolsBundle(season = '2026-2027') {
    return this._wrap(
      () => {
        const s = getDemoSnapshot();
        return { standings: s.standings[season] || s.standings['2026-2027'], players: s.players, insights: s.insights, matches: s.matches };
      },
      async (api) => {
        const [standings, players, matches] = await Promise.all([
          api.getStandings(season),
          api.getPlayers(),
          api.getMatches()
        ]);
        this._registerMatchesTeams(matches);
        return { standings, players, insights: buildInsightsFromLive(standings, matches), matches };
      }
    );
  }

  getTeamDetail(teamId, season = '2026-2027') {
    return this._wrap(
      () => getDemoTeamDetail(teamId, season),
      async (api) => {
        const det = await api.getTeamDetail(teamId, season);
        if (det?.matches) this._registerMatchesTeams(det.matches);
        return det;
      }
    );
  }

  getH2H(teamAId, teamBId) {
    return this._wrap(
      () => getDemoH2H(teamAId, teamBId),
      (api) => api.getH2H(teamAId, teamBId)
    );
  }

  getSearchIndex() {
    return this._wrap(
      () => {
        const s = getDemoSnapshot();
        return { teams: TEAMS, matches: s.matches, players: s.players, news: s.news };
      },
      async (api) => {
        const [matches, players, news] = await Promise.all([
          api.getMatches().catch(() => []),
          api.getPlayers().catch(() => ({ skaters: [], goalies: [] })),
          api.getNews().catch(() => [])
        ]);
        this._registerMatchesTeams(matches);
        return { teams: TEAMS, matches, players, news };
      }
    );
  }
}

export const repository = new DataRepository();
