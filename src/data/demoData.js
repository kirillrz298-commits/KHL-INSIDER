// Deterministic DEMONSTRATION data generator for KHL IQ
// IMPORTANT: All scores, standings, stats, rosters, and news here are EXPLICITLY labeled DEMO/TEST data.
// Real live data is loaded via khlApiAdapter.js when an API endpoint is connected in Profile -> Источник данных.

import { TEAMS, TEAMS_BY_ID } from './teams.js';
import { getDateKey } from '../utils/format.js';

// Deterministic pseudo-random helper so demo data stays stable across refreshes
function seeded(seed) {
  let x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

// Generic clearly-labeled demo player name pools (avoids assigning fake stats to real athletes)
const DEMO_FIRST_NAMES = [
  'Артём', 'Максим', 'Даниил', 'Илья', 'Никита', 'Егор', 'Кирилл', 'Алексей',
  'Дмитрий', 'Сергей', 'Иван', 'Андрей', 'Павел', 'Михаил', 'Роман', 'Владислав',
  'Тимур', 'Станислав', 'Ярослав', 'Глеб', 'Матвей', 'Антон', 'Виктор', 'Денис'
];

const DEMO_LAST_NAMES = [
  'Воронов', 'Соколов', 'Белов', 'Морозов', 'Громов', 'Орлов', 'Волков', 'Лебедев',
  'Медведев', 'Новиков', 'Козлов', 'Семёнов', 'Фролов', 'Титов', 'Куликов', 'Дроздов',
  'Крылов', 'Макаров', 'Щукин', 'Лапин', 'Зайцев', 'Бобров', 'Сорокин', 'Яковлев'
];

function buildDemoRoster(teamId) {
  const teamIdx = TEAMS.findIndex((t) => t.id === teamId) + 1;
  const pickName = (slot) => {
    const fn = DEMO_FIRST_NAMES[(teamIdx * 5 + slot * 3) % DEMO_FIRST_NAMES.length];
    const ln = DEMO_LAST_NAMES[(teamIdx * 7 + slot * 5) % DEMO_LAST_NAMES.length];
    return `${fn} ${ln}`;
  };

  const goalies = [
    { num: 30 + (teamIdx % 9), name: pickName(1), pos: 'ВРТ', games: 24 + (teamIdx % 8), gaa: +(1.85 + seeded(teamIdx * 11) * 0.95).toFixed(2), svPct: +(91.2 + seeded(teamIdx * 13) * 2.8).toFixed(1), shutouts: Math.floor(seeded(teamIdx * 17) * 5) },
    { num: 70 + (teamIdx % 8), name: pickName(2), pos: 'ВРТ', games: 10 + (teamIdx % 6), gaa: +(2.1 + seeded(teamIdx * 19) * 1.1).toFixed(2), svPct: +(90.1 + seeded(teamIdx * 23) * 2.7).toFixed(1), shutouts: Math.floor(seeded(teamIdx * 29) * 2) }
  ];

  const defenders = Array.from({ length: 6 }, (_, i) => {
    const games = 28 + Math.floor(seeded(teamIdx * 31 + i) * 12);
    const goals = 2 + Math.floor(seeded(teamIdx * 37 + i) * 8);
    const assists = 6 + Math.floor(seeded(teamIdx * 41 + i) * 16);
    return {
      num: [2, 5, 8, 22, 44, 77][i],
      name: pickName(3 + i),
      pos: 'ЗАЩ',
      games,
      goals,
      assists,
      points: goals + assists,
      pim: 10 + Math.floor(seeded(teamIdx * 43 + i) * 34)
    };
  });

  const forwards = Array.from({ length: 9 }, (_, i) => {
    const games = 27 + Math.floor(seeded(teamIdx * 47 + i) * 14);
    const goals = 5 + Math.floor(seeded(teamIdx * 53 + i) * 18);
    const assists = 7 + Math.floor(seeded(teamIdx * 59 + i) * 22);
    return {
      num: [7, 10, 11, 14, 17, 19, 27, 71, 91][i],
      name: pickName(9 + i),
      pos: 'НАП',
      games,
      goals,
      assists,
      points: goals + assists,
      pim: 6 + Math.floor(seeded(teamIdx * 61 + i) * 28)
    };
  });

  return { goalies, defenders, forwards };
}

function buildTeamStats(team, seasonId) {
  const idx = TEAMS.findIndex((t) => t.id === team.id) + 1;
  const sFactor = seasonId === '2025-2026' ? 1.7 : 0.3;
  const games = seasonId === '2025-2026' ? 68 : 38 + (idx % 4);
  const strength = 0.42 + seeded(idx * 17 + sFactor) * 0.34;
  const wins = Math.round(games * strength);
  const otLosses = 2 + Math.floor(seeded(idx * 23 + sFactor) * 6);
  const losses = Math.max(0, games - wins - otLosses);
  const points = wins * 2 + otLosses;

  const gfPerGame = +(2.15 + strength * 1.45 + seeded(idx * 29) * 0.35).toFixed(2);
  const gaPerGame = +(3.45 - strength * 1.25 + seeded(idx * 31) * 0.3).toFixed(2);
  const gf = Math.round(gfPerGame * games);
  const ga = Math.round(gaPerGame * games);

  const formPool = Array.from({ length: 5 }, (_, k) => {
    const r = seeded(idx * 101 + k * 7 + sFactor);
    if (r < strength + 0.08) return 'В';
    if (r < strength + 0.22) return 'ОТ';
    return 'П';
  });

  const homeWins = Math.min(wins, Math.round(wins * 0.56));
  const homeGames = Math.round(games / 2);
  const awayWins = Math.max(0, wins - homeWins);
  const awayGames = Math.max(1, games - homeGames);

  return {
    teamId: team.id,
    conference: team.conference,
    division: team.division,
    games,
    wins,
    otLosses,
    losses,
    points,
    gf,
    ga,
    form: formPool,
    avg: {
      gf: gfPerGame,
      ga: gaPerGame,
      sog: +(27.4 + seeded(idx * 37 + sFactor) * 8.6).toFixed(1),
      ppPct: +(14.2 + seeded(idx * 41 + sFactor) * 12.8).toFixed(1),
      pkPct: +(74.5 + seeded(idx * 43 + sFactor) * 13.5).toFixed(1)
    },
    splits: {
      home: `${homeWins}–${Math.max(0, homeGames - homeWins)}`,
      away: `${awayWins}–${Math.max(0, awayGames - awayWins)}`,
      homeWinPct: Math.round((homeWins / homeGames) * 100),
      awayWinPct: Math.round((awayWins / awayGames) * 100)
    }
  };
}

function buildDemoStandings(seasonId = '2026-2027') {
  const sortConf = (conf) => TEAMS
    .filter((t) => t.conference === conf)
    .map((t) => buildTeamStats(t, seasonId))
    .sort((a, b) => (b.points - a.points) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.wins - a.wins))
    .map((row, i) => ({ ...row, rank: i + 1 }));

  return {
    season: seasonId,
    west: sortConf('west'),
    east: sortConf('east')
  };
}

function buildPeriodBreakdown(homeScore, awayScore, seed, hasOT = false) {
  const pCount = 3;
  const h = [0, 0, 0];
  const a = [0, 0, 0];
  let remH = homeScore;
  let remA = awayScore;

  if (hasOT) {
    if (homeScore > awayScore) remH -= 1;
    else if (awayScore > homeScore) remA -= 1;
  }

  for (let i = 0; i < remH; i++) h[Math.floor(seeded(seed + i * 13) * pCount)]++;
  for (let i = 0; i < remA; i++) a[Math.floor(seeded(seed + i * 17 + 9) * pCount)]++;

  const periods = [0, 1, 2].map((i) => ({
    label: `${i + 1}П`,
    home: h[i],
    away: a[i],
    homeShots: 7 + Math.floor(seeded(seed + i * 21) * 9),
    awayShots: 7 + Math.floor(seeded(seed + i * 29) * 9)
  }));

  if (hasOT) {
    periods.push({
      label: 'ОТ',
      home: homeScore > awayScore ? 1 : 0,
      away: awayScore > homeScore ? 1 : 0,
      homeShots: 2 + Math.floor(seeded(seed + 71) * 4),
      awayShots: 2 + Math.floor(seeded(seed + 77) * 4)
    });
  }
  return periods;
}

function buildMatchEvents(match) {
  if (match.status === 'scheduled') return [];
  const homeRoster = buildDemoRoster(match.homeId);
  const awayRoster = buildDemoRoster(match.awayId);
  const events = [];

  const totalGoals = match.homeScore + match.awayScore;
  let hLeft = match.homeScore;
  let aLeft = match.awayScore;
  let curH = 0;
  let curA = 0;

  for (let i = 0; i < totalGoals; i++) {
    const isHome = hLeft > 0 && (aLeft === 0 || seeded(match.seed + i * 19) > 0.48);
    if (isHome) { hLeft--; curH++; } else { aLeft--; curA++; }
    const roster = isHome ? homeRoster.forwards : awayRoster.forwards;
    const scorer = roster[(i * 2 + match.seed) % roster.length];
    const assist1 = roster[(i * 2 + 1 + match.seed) % roster.length];
    const assist2 = seeded(match.seed + i * 23) > 0.35 ? roster[(i * 2 + 3 + match.seed) % roster.length] : null;
    const minute = Math.min(59, Math.max(2, Math.round(((i + 0.6) / Math.max(1, totalGoals)) * (match.status === 'live' ? 37 : 56))));
    const sec = String(Math.floor(seeded(match.seed + i * 31) * 59)).padStart(2, '0');
    const situation = seeded(match.seed + i * 41) > 0.72 ? 'Бол.' : 'Равн.';

    events.push({
      type: 'goal',
      minute,
      time: `${String(minute).padStart(2, '0')}:${sec}`,
      teamId: isHome ? match.homeId : match.awayId,
      scoreAfter: `${curH}:${curA}`,
      player: `${scorer.name} (#${scorer.num})`,
      assists: [assist1.name, assist2?.name].filter(Boolean).join(', '),
      situation
    });
  }

  // Add 3 sample penalties
  for (let p = 0; p < 3; p++) {
    const isHome = p % 2 === 0;
    const def = (isHome ? homeRoster.defenders : awayRoster.defenders)[p];
    const minute = 8 + p * 14 + Math.floor(seeded(match.seed + p * 13) * 6);
    if (match.status === 'live' && minute > 38) continue;
    events.push({
      type: 'penalty',
      minute,
      time: `${String(minute).padStart(2, '0')}:18`,
      teamId: isHome ? match.homeId : match.awayId,
      player: `${def.name} (#${def.num})`,
      reason: ['Подножка', 'Задержка клюшкой', 'Толчок на борт'][p % 3],
      duration: '2 мин'
    });
  }

  return events.sort((a, b) => a.minute - b.minute);
}

function buildDemoH2H(teamAId, teamBId, seed = 1) {
  const dates = ['2026-11-18', '2026-10-04', '2026-02-22', '2025-12-11', '2025-10-19'];
  const games = dates.map((date, idx) => {
    const isHomeA = idx % 2 === 0;
    const sA = 1 + Math.floor(seeded(seed + idx * 17) * 5);
    let sB = 1 + Math.floor(seeded(seed + idx * 23) * 4);
    const ot = sA === sB;
    if (ot) {
      if (idx % 2 === 0) sB = Math.max(0, sB - 1);
    }
    return {
      date,
      homeId: isHomeA ? teamAId : teamBId,
      awayId: isHomeA ? teamBId : teamAId,
      homeScore: isHomeA ? sA : sB,
      awayScore: isHomeA ? sB : sA,
      ot
    };
  });

  let winsA = 0;
  let winsB = 0;
  games.forEach((g) => {
    const aWon = (g.homeId === teamAId && g.homeScore > g.awayScore) || (g.awayId === teamAId && g.awayScore > g.homeScore);
    if (aWon) winsA++;
    else winsB++;
  });

  return { teamAId, teamBId, winsA, winsB, total: games.length, games };
}

function buildDemoMatches() {
  const dYesterday = getDateKey(-1);
  const dToday = getDateKey(0);
  const dTomorrow = getDateKey(1);
  const dPlus2 = getDateKey(2);
  const dPlus3 = getDateKey(3);

  const specs = [
    // TODAY — LIVE & SCHEDULED & FINISHED
    { id: 'm-101', seed: 11, date: dToday, time: '17:00', homeId: 'metallurg', awayId: 'ak-bars', status: 'live', period: '2-й период • 14:28', homeScore: 2, awayScore: 1, featured: true, round: 'Регулярный чемпионат' },
    { id: 'm-102', seed: 17, date: dToday, time: '17:30', homeId: 'avangard', awayId: 'traktor', status: 'live', period: '2-й период • 06:11', homeScore: 3, awayScore: 3, featured: true, round: 'Регулярный чемпионат' },
    { id: 'm-103', seed: 23, date: dToday, time: '19:30', homeId: 'lokomotiv', awayId: 'ska', status: 'scheduled', period: 'Начало в 19:30 МСК', homeScore: null, awayScore: null, featured: true, round: 'Матч дня' },
    { id: 'm-104', seed: 29, date: dToday, time: '19:30', homeId: 'cska', awayId: 'spartak', status: 'scheduled', period: 'Московское дерби', homeScore: null, awayScore: null, featured: true, round: 'Дерби' },
    { id: 'm-105', seed: 31, date: dToday, time: '19:00', homeId: 'dynamo-msk', awayId: 'severstal', status: 'scheduled', period: 'Начало в 19:00 МСК', homeScore: null, awayScore: null, featured: false, round: 'Регулярный чемпионат' },
    { id: 'm-106', seed: 37, date: dToday, time: '14:30', homeId: 'salavat', awayId: 'avtomobilist', status: 'finished', period: 'Итоговый счёт', homeScore: 4, awayScore: 2, featured: true, round: 'Регулярный чемпионат' },
    { id: 'm-107', seed: 41, date: dToday, time: '12:30', homeId: 'admiral', awayId: 'amur', status: 'finished', period: 'ОТ', homeScore: 2, awayScore: 3, hasOT: true, featured: false, round: 'Дальневосточное дерби' },

    // YESTERDAY — FINISHED
    { id: 'm-201', seed: 43, date: dYesterday, time: '19:30', homeId: 'ska', awayId: 'dynamo-mn', status: 'finished', period: 'Итоговый счёт', homeScore: 5, awayScore: 2, featured: false, round: 'Регулярный чемпионат' },
    { id: 'm-202', seed: 47, date: dYesterday, time: '19:00', homeId: 'torpedo', awayId: 'lada', status: 'finished', period: 'Итоговый счёт', homeScore: 3, awayScore: 1, featured: false, round: 'Регулярный чемпионат' },
    { id: 'm-203', seed: 53, date: dYesterday, time: '17:00', homeId: 'sibir', awayId: 'barys', status: 'finished', period: 'ОТ', homeScore: 3, awayScore: 2, hasOT: true, featured: false, round: 'Регулярный чемпионат' },
    { id: 'm-204', seed: 59, date: dYesterday, time: '19:30', homeId: 'sochi', awayId: 'shanghai', status: 'finished', period: 'Итоговый счёт', homeScore: 2, awayScore: 4, featured: false, round: 'Регулярный чемпионат' },
    { id: 'm-205', seed: 61, date: dYesterday, time: '19:00', homeId: 'neftekhimik', awayId: 'lokomotiv', status: 'finished', period: 'Итоговый счёт', homeScore: 1, awayScore: 3, featured: false, round: 'Регулярный чемпионат' },

    // TOMORROW — SCHEDULED
    { id: 'm-301', seed: 67, date: dTomorrow, time: '17:00', homeId: 'traktor', awayId: 'metallurg', status: 'scheduled', period: 'Южноуральское дерби', homeScore: null, awayScore: null, featured: true, round: 'Дерби' },
    { id: 'm-302', seed: 71, date: dTomorrow, time: '19:00', homeId: 'ak-bars', awayId: 'salavat', status: 'scheduled', period: 'Зелёное дерби', homeScore: null, awayScore: null, featured: true, round: 'Дерби' },
    { id: 'm-303', seed: 73, date: dTomorrow, time: '19:30', homeId: 'spartak', awayId: 'dynamo-msk', status: 'scheduled', period: 'Московское дерби', homeScore: null, awayScore: null, featured: false, round: 'Дерби' },
    { id: 'm-304', seed: 79, date: dTomorrow, time: '19:10', homeId: 'dynamo-mn', awayId: 'cska', status: 'scheduled', period: 'Начало в 19:10 МСК', homeScore: null, awayScore: null, featured: false, round: 'Регулярный чемпионат' },
    { id: 'm-305', seed: 83, date: dTomorrow, time: '17:00', homeId: 'avtomobilist', awayId: 'avangard', status: 'scheduled', period: 'Начало в 17:00 МСК', homeScore: null, awayScore: null, featured: false, round: 'Регулярный чемпионат' },

    // FUTURE DATES (+2, +3 days)
    { id: 'm-401', seed: 89, date: dPlus2, time: '19:30', homeId: 'ska', awayId: 'lokomotiv', status: 'scheduled', period: 'Начало в 19:30 МСК', homeScore: null, awayScore: null, featured: false, round: 'Регулярный чемпионат' },
    { id: 'm-402', seed: 97, date: dPlus2, time: '19:00', homeId: 'severstal', awayId: 'torpedo', status: 'scheduled', period: 'Начало в 19:00 МСК', homeScore: null, awayScore: null, featured: false, round: 'Регулярный чемпионат' },
    { id: 'm-403', seed: 101, date: dPlus3, time: '15:30', homeId: 'sibir', awayId: 'ak-bars', status: 'scheduled', period: 'Начало в 15:30 МСК', homeScore: null, awayScore: null, featured: false, round: 'Регулярный чемпионат' }
  ];

  return specs.map((s) => {
    const homeTeam = TEAMS_BY_ID[s.homeId];
    const periods = s.status === 'scheduled'
      ? []
      : buildPeriodBreakdown(s.homeScore, s.awayScore, s.seed, s.hasOT);

    const hSog = periods.reduce((acc, p) => acc + p.homeShots, 0) || Math.round(28 + seeded(s.seed) * 10);
    const aSog = periods.reduce((acc, p) => acc + p.awayShots, 0) || Math.round(26 + seeded(s.seed + 3) * 10);

    const stats = {
      shots: [hSog + 11, aSog + 10],
      sog: [hSog, aSog],
      pim: [4 + Math.floor(seeded(s.seed + 5) * 10), 4 + Math.floor(seeded(s.seed + 7) * 10)],
      ppPct: [+(14 + seeded(s.seed + 9) * 26).toFixed(0), +(10 + seeded(s.seed + 11) * 24).toFixed(0)],
      ppRatio: [`${1 + Math.floor(seeded(s.seed + 2) * 2)}/4`, `${Math.floor(seeded(s.seed + 4) * 2)}/3`],
      faceoffPct: [52, 48],
      blocks: [10 + Math.floor(seeded(s.seed + 13) * 11), 10 + Math.floor(seeded(s.seed + 15) * 11)],
      hits: [14 + Math.floor(seeded(s.seed + 19) * 12), 14 + Math.floor(seeded(s.seed + 21) * 12)]
    };
    const foHome = Math.round(44 + seeded(s.seed + 17) * 12);
    stats.faceoffPct = [foHome, 100 - foHome];

    const momentum = Array.from({ length: 18 }, (_, i) => Math.round((seeded(s.seed + i * 7) - 0.48) * 150));

    return {
      ...s,
      venue: homeTeam?.arena || 'Ледовая арена',
      city: homeTeam?.city || '',
      periods,
      stats,
      momentum,
      events: buildMatchEvents(s),
      rosters: {
        home: buildDemoRoster(s.homeId),
        away: buildDemoRoster(s.awayId)
      },
      h2h: buildDemoH2H(s.homeId, s.awayId, s.seed)
    };
  });
}

function buildDemoPlayers() {
  const skaters = [];
  const goalies = [];
  TEAMS.forEach((team) => {
    const roster = buildDemoRoster(team.id);
    roster.forwards.slice(0, 3).forEach((p) => skaters.push({ ...p, teamId: team.id, id: `${team.id}-f-${p.num}` }));
    roster.defenders.slice(0, 2).forEach((p) => skaters.push({ ...p, teamId: team.id, id: `${team.id}-d-${p.num}` }));
    roster.goalies.slice(0, 1).forEach((g) => goalies.push({ ...g, teamId: team.id, id: `${team.id}-g-${g.num}` }));
  });

  skaters.sort((a, b) => (b.points - a.points) || (b.goals - a.goals));
  goalies.sort((a, b) => (b.svPct - a.svPct) || (a.gaa - b.gaa));
  return { skaters, goalies };
}

function buildDemoNews() {
  const today = getDateKey(0);
  const yesterday = getDateKey(-1);
  return [
    {
      id: 'n-1',
      category: 'khl',
      categoryLabel: 'Новости КХЛ',
      title: '[ДЕМО] Плотная борьба за первую четвёрку на Западе и Востоке',
      excerpt: 'Демонстрационный аналитический обзор темпа набора очков перед ключевым игровым отрезком регулярного чемпионата.',
      date: today,
      time: '12:40',
      readMin: 3,
      featured: true,
      relatedTeams: ['lokomotiv', 'ska', 'metallurg'],
      body: [
        'Внимание: эта статья является демонстрационным примером оформления новостной ленты KHL IQ. После подключения реального источника данных здесь будут публиковаться актуальные материалы.',
        'На текущем демонстрационном отрезке сразу несколько клубов сохраняют минимальную дистанцию в турнирной таблице. Ключевыми факторами выступают игра в большинстве, надёжность вратарей в концовках третьих периодов и глубина состава при плотном календаре.',
        'Аналитики обращают внимание на разницу между ожидаемыми и заброшенными шайбами при игре 5 на 5, а также на процент выигранных вбрасываний в зоне атаки — эти показатели позволяют точнее оценивать форму клубов.'
      ]
    },
    {
      id: 'n-2',
      category: 'reviews',
      categoryLabel: 'Обзоры матчей',
      title: '[ДЕМО] Итоги игрового дня: камбэки, овертаймы и яркая игра в большинстве',
      excerpt: 'Разбор ключевых статистических отрезков завершённых тестовых матчей и динамика бросковой активности по периодам.',
      date: today,
      time: '10:15',
      readMin: 4,
      featured: false,
      relatedTeams: ['salavat', 'avtomobilist', 'admiral', 'amur'],
      body: [
        'Тестовый обзор игрового дня демонстрирует, как KHL IQ отображает аналитические разборы матчей.',
        'Дальневосточное дерби завершилось в овертайме при равной бросковой активности, а высокий процент реализации лишнего стал решающим фактором во втором периоде.',
        'В разделе «Матчи» можно открыть любую игру и изучить поминутный протокол событий, периоды, вбрасывания и график индекса давления.'
      ]
    },
    {
      id: 'n-3',
      category: 'transfers',
      categoryLabel: 'Трансферы',
      title: '[ДЕМО] Пример ленты трансферных переходов и обменов клубов КХЛ',
      excerpt: 'Структура карточки для отображения официальных новостей о контрактах, обменах и усилениях составов.',
      date: yesterday,
      time: '18:20',
      readMin: 2,
      featured: false,
      relatedTeams: ['cska', 'spartak'],
      body: [
        'Данная карточка показывает формат публикации трансферных новостей внутри Telegram Mini App.',
        'При интеграции API или RSS-канала лиги каждая новость будет автоматически привязываться к соответствующим клубам, чтобы болельщики могли переходить прямо на страницу команды.'
      ]
    },
    {
      id: 'n-4',
      category: 'injuries',
      categoryLabel: 'Травмы и составы',
      title: '[ДЕМО] Оперативные изменения в заявках перед вечерними матчами',
      excerpt: 'Удобный блок статуса игроков, ротации звеньев и ориентировочных стартовых вратарей (тестовая запись).',
      date: yesterday,
      time: '15:05',
      readMin: 2,
      featured: false,
      relatedTeams: ['ak-bars', 'traktor'],
      body: [
        'Раздел «Травмы и составы» предназначен для оперативного информирования о возвращении хоккеистов из лазарета и изменениях в игровых сочетаниях.',
        'В демонстрационном режиме реальные медицинские статусы игроков не используются и не выдумываются.'
      ]
    },
    {
      id: 'n-5',
      category: 'interviews',
      categoryLabel: 'Интервью',
      title: '[ДЕМО] Разговор о тактике спецбригад и контроле нейтральной зоны',
      excerpt: 'Пример редакционного интервью с акцентом на продвинутую хоккейную статистику и разбор видеомоментов.',
      date: yesterday,
      time: '11:30',
      readMin: 5,
      featured: false,
      relatedTeams: ['avangard', 'dynamo-msk'],
      body: [
        'Современный хоккей всё сильнее опирается на аналитику: качество входов в зону с контролем шайбы, блокирование бросков с убойных позиций и работу на точке вбрасывания.',
        'В режиме реального подключения API в этом разделе будут отображаться актуальные комментарии тренеров и игроков после матчей.'
      ]
    },
    {
      id: 'n-6',
      category: 'clubs',
      categoryLabel: 'Новости клубов',
      title: '[ДЕМО] Анонс домашних серий и фанатских активностей на аренах',
      excerpt: 'Тестовая новость клубной рубрики с тегами команд и быстрым переходом к расписанию.',
      date: yesterday,
      time: '09:00',
      readMin: 3,
      featured: false,
      relatedTeams: ['torpedo', 'severstal', 'dynamo-mn'],
      body: [
        'В клубной рубрике пользователи смогут отслеживать анонсы домашних серий, тематические матчи и события вокруг своих избранных команд.',
        'Добавьте любимые клубы в «Избранное», чтобы быстрее находить их матчи и новости на главном экране KHL IQ.'
      ]
    }
  ];
}

function buildDemoInsights(standings, matches) {
  const upcoming = matches.filter((m) => m.status === 'scheduled' || m.status === 'live').slice(0, 5);
  const allRows = Object.fromEntries([...standings.west, ...standings.east].map((r) => [r.teamId, r]));

  return upcoming.map((m) => {
    const h = allRows[m.homeId];
    const a = allRows[m.awayId];
    const hTeam = TEAMS_BY_ID[m.homeId];
    const aTeam = TEAMS_BY_ID[m.awayId];
    const ppLead = h.avg.ppPct >= a.avg.ppPct ? hTeam.name : aTeam.name;
    const defLead = h.avg.ga <= a.avg.ga ? hTeam.name : aTeam.name;

    return {
      matchId: m.id,
      date: m.date,
      time: m.time,
      homeId: m.homeId,
      awayId: m.awayId,
      status: m.status,
      homeRow: h,
      awayRow: a,
      h2h: m.h2h,
      highlights: [
        `По реализации большинства выше показатель у клуба ${ppLead} (${Math.max(h.avg.ppPct, a.avg.ppPct)}% против ${Math.min(h.avg.ppPct, a.avg.ppPct)}%).`,
        `В обороне надёжнее действует ${defLead}: в среднем ${Math.min(h.avg.ga, a.avg.ga)} пропущенных шайб за игру.`,
        `Домашний баланс ${hTeam.name}: ${h.splits.home} (${h.splits.homeWinPct}% побед); гостевой у ${aTeam.name}: ${a.splits.away} (${a.splits.awayWinPct}%).`,
        `В последних ${m.h2h.total} тестовых очных встречах перевес ${m.h2h.winsA >= m.h2h.winsB ? hTeam.name : aTeam.name}: ${Math.max(m.h2h.winsA, m.h2h.winsB)}–${Math.min(m.h2h.winsA, m.h2h.winsB)}.`
      ]
    };
  });
}

// Cached single deterministic demo snapshot
let _demoCache = null;

export function getDemoSnapshot() {
  if (_demoCache) return _demoCache;
  const standings2627 = buildDemoStandings('2026-2027');
  const standings2526 = buildDemoStandings('2025-2026');
  const matches = buildDemoMatches();
  const players = buildDemoPlayers();
  const news = buildDemoNews();
  const insights = buildDemoInsights(standings2627, matches);

  _demoCache = {
    teams: TEAMS,
    matches,
    standings: {
      '2026-2027': standings2627,
      '2025-2026': standings2526
    },
    players,
    news,
    insights,
    generatedAt: new Date().toISOString()
  };
  return _demoCache;
}

export function getDemoTeamDetail(teamId, season = '2026-2027') {
  const snap = getDemoSnapshot();
  const team = TEAMS_BY_ID[teamId];
  if (!team) return null;
  const table = [...snap.standings[season].west, ...snap.standings[season].east];
  const standing = table.find((r) => r.teamId === teamId);
  const roster = buildDemoRoster(teamId);
  const teamMatches = snap.matches.filter((m) => m.homeId === teamId || m.awayId === teamId);
  return { team, standing, roster, matches: teamMatches };
}

export function getDemoH2H(teamAId, teamBId) {
  const idxA = TEAMS.findIndex((t) => t.id === teamAId) + 1;
  const idxB = TEAMS.findIndex((t) => t.id === teamBId) + 1;
  return buildDemoH2H(teamAId, teamBId, idxA * 31 + idxB * 17);
}
