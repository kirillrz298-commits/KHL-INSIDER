// Dynamic KHL teams registry — populated live from /api/teams (official KHL IDs & PNG logos)

export let TEAMS = [
  { id: '26', name: 'Локомотив', fullName: 'Локомотив Ярославль', city: 'Ярославль', abbr: 'ЛОК', conference: 'west', conferenceLabel: 'Западная конференция', division: 'Дивизион Тарасова', arena: 'Арена-2000 Локомотив', colors: ['#C8102E', '#FFFFFF'] },
  { id: '16', name: 'ЦСКА', fullName: 'ЦСКА Москва', city: 'Москва', abbr: 'ЦСКА', conference: 'west', conferenceLabel: 'Западная конференция', division: 'Дивизион Тарасова', arena: 'ЦСКА Арена', colors: ['#D71920', '#4DA3FF'] },
  { id: '24', name: 'Динамо М', fullName: 'Динамо Москва', city: 'Москва', abbr: 'ДИН', conference: 'west', conferenceLabel: 'Западная конференция', division: 'Дивизион Тарасова', arena: 'ВТБ Арена', colors: ['#1656B4', '#FFFFFF'] },
  { id: '38', name: 'Динамо Мн', fullName: 'Динамо Минск', city: 'Минск', abbr: 'ДМН', conference: 'west', conferenceLabel: 'Западная конференция', division: 'Дивизион Тарасова', arena: 'Минск-Арена', colors: ['#006BB6', '#38BDF8'] },
  { id: '29', name: 'СКА', fullName: 'СКА Санкт-Петербург', city: 'Санкт-Петербург', abbr: 'СКА', conference: 'west', conferenceLabel: 'Западная конференция', division: 'Дивизион Боброва', arena: 'СКА Арена', colors: ['#0B4EA2', '#E11D48'] },
  { id: '17', name: 'Спартак', fullName: 'Спартак Москва', city: 'Москва', abbr: 'СПА', conference: 'west', conferenceLabel: 'Западная конференция', division: 'Дивизион Боброва', arena: 'Мегаспорт', colors: ['#DC2626', '#FFFFFF'] },
  { id: '10', name: 'Авангард', fullName: 'Авангард Омск', city: 'Омск', abbr: 'АВГ', conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Дивизион Чернышева', arena: 'G-Drive Арена', colors: ['#DC2626', '#FBBF24'] },
  { id: '28', name: 'Трактор', fullName: 'Трактор Челябинск', city: 'Челябинск', abbr: 'ТРА', conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Дивизион Харламова', arena: 'Арена Трактор', colors: ['#1E293B', '#FFFFFF'] },
  { id: '46', name: 'Барыс', fullName: 'Барыс Астана', city: 'Астана', abbr: 'БАР', conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Дивизион Чернышева', arena: 'Барыс Арена', colors: ['#00A3E0', '#FCD116'] }
];

export const TEAMS_BY_ID = Object.fromEntries(TEAMS.map((t) => [String(t.id), t]));

export function setLiveTeams(liveList) {
  if (!Array.isArray(liveList) || !liveList.length) return;
  TEAMS.splice(0, TEAMS.length, ...liveList.map((t) => ({ ...t, id: String(t.id) })));
  Object.keys(TEAMS_BY_ID).forEach((k) => delete TEAMS_BY_ID[k]);
  TEAMS.forEach((t) => { TEAMS_BY_ID[String(t.id)] = t; });
}

export function registerTeam(team) {
  if (!team || team.id == null) return;
  const id = String(team.id);
  const existing = TEAMS_BY_ID[id];
  if (!existing) {
    const merged = { ...team, id };
    TEAMS_BY_ID[id] = merged;
    TEAMS.push(merged);
  } else if (team.logoUrl && !existing.logoUrl) {
    existing.logoUrl = team.logoUrl;
  }
}

export function getTeam(id) {
  if (id == null) return null;
  return TEAMS_BY_ID[String(id)] || null;
}
