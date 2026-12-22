// Dynamic 32 NHL teams registry — populated live from /api/teams (official NHL.com SVG logos)

const logo = (ab) => `https://assets.nhle.com/logos/nhl/svg/${ab}_dark.svg`;

export let TEAMS = [
  { id: 'ANA', abbr: 'ANA', name: 'Анахайм', fullName: 'Anaheim Ducks', city: 'Anaheim', logoUrl: logo('ANA'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Тихоокеанский', colors: ['#F47A38', '#B9975B'] },
  { id: 'BOS', abbr: 'BOS', name: 'Бостон', fullName: 'Boston Bruins', city: 'Boston', logoUrl: logo('BOS'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Атлантический', colors: ['#FFB81C', '#111111'] },
  { id: 'BUF', abbr: 'BUF', name: 'Баффало', fullName: 'Buffalo Sabres', city: 'Buffalo', logoUrl: logo('BUF'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Атлантический', colors: ['#003087', '#FFB81C'] },
  { id: 'CGY', abbr: 'CGY', name: 'Калгари', fullName: 'Calgary Flames', city: 'Calgary', logoUrl: logo('CGY'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Тихоокеанский', colors: ['#C8102E', '#F1BE48'] },
  { id: 'CAR', abbr: 'CAR', name: 'Каролина', fullName: 'Carolina Hurricanes', city: 'Raleigh', logoUrl: logo('CAR'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Столичный', colors: ['#CC0000', '#FFFFFF'] },
  { id: 'CHI', abbr: 'CHI', name: 'Чикаго', fullName: 'Chicago Blackhawks', city: 'Chicago', logoUrl: logo('CHI'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Центральный', colors: ['#CF0A2C', '#FFFFFF'] },
  { id: 'COL', abbr: 'COL', name: 'Колорадо', fullName: 'Colorado Avalanche', city: 'Denver', logoUrl: logo('COL'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Центральный', colors: ['#6F263D', '#236192'] },
  { id: 'CBJ', abbr: 'CBJ', name: 'Коламбус', fullName: 'Columbus Blue Jackets', city: 'Columbus', logoUrl: logo('CBJ'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Столичный', colors: ['#002654', '#CE1126'] },
  { id: 'DAL', abbr: 'DAL', name: 'Даллас', fullName: 'Dallas Stars', city: 'Dallas', logoUrl: logo('DAL'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Центральный', colors: ['#006847', '#8F8F8C'] },
  { id: 'DET', abbr: 'DET', name: 'Детройт', fullName: 'Detroit Red Wings', city: 'Detroit', logoUrl: logo('DET'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Атлантический', colors: ['#CE1126', '#FFFFFF'] },
  { id: 'EDM', abbr: 'EDM', name: 'Эдмонтон', fullName: 'Edmonton Oilers', city: 'Edmonton', logoUrl: logo('EDM'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Тихоокеанский', colors: ['#041E42', '#FF4C00'] },
  { id: 'FLA', abbr: 'FLA', name: 'Флорида', fullName: 'Florida Panthers', city: 'Sunrise', logoUrl: logo('FLA'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Атлантический', colors: ['#C8102E', '#B9975B'] },
  { id: 'LAK', abbr: 'LAK', name: 'Лос-Анджелес', fullName: 'Los Angeles Kings', city: 'Los Angeles', logoUrl: logo('LAK'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Тихоокеанский', colors: ['#111111', '#A2AAAD'] },
  { id: 'MIN', abbr: 'MIN', name: 'Миннесота', fullName: 'Minnesota Wild', city: 'Saint Paul', logoUrl: logo('MIN'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Центральный', colors: ['#154734', '#A6192E'] },
  { id: 'MTL', abbr: 'MTL', name: 'Монреаль', fullName: 'Montréal Canadiens', city: 'Montréal', logoUrl: logo('MTL'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Атлантический', colors: ['#AF1E2D', '#192168'] },
  { id: 'NSH', abbr: 'NSH', name: 'Нэшвилл', fullName: 'Nashville Predators', city: 'Nashville', logoUrl: logo('NSH'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Центральный', colors: ['#FFB81C', '#041E42'] },
  { id: 'NJD', abbr: 'NJD', name: 'Нью-Джерси', fullName: 'New Jersey Devils', city: 'Newark', logoUrl: logo('NJD'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Столичный', colors: ['#CE1126', '#FFFFFF'] },
  { id: 'NYI', abbr: 'NYI', name: 'Айлендерс', fullName: 'New York Islanders', city: 'Elmont', logoUrl: logo('NYI'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Столичный', colors: ['#00539B', '#F47D30'] },
  { id: 'NYR', abbr: 'NYR', name: 'Рейнджерс', fullName: 'New York Rangers', city: 'New York', logoUrl: logo('NYR'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Столичный', colors: ['#0038A8', '#CE1126'] },
  { id: 'OTT', abbr: 'OTT', name: 'Оттава', fullName: 'Ottawa Senators', city: 'Ottawa', logoUrl: logo('OTT'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Атлантический', colors: ['#C52032', '#C2912C'] },
  { id: 'PHI', abbr: 'PHI', name: 'Филадельфия', fullName: 'Philadelphia Flyers', city: 'Philadelphia', logoUrl: logo('PHI'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Столичный', colors: ['#F74902', '#FFFFFF'] },
  { id: 'PIT', abbr: 'PIT', name: 'Питтсбург', fullName: 'Pittsburgh Penguins', city: 'Pittsburgh', logoUrl: logo('PIT'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Столичный', colors: ['#FCB514', '#111111'] },
  { id: 'SJS', abbr: 'SJS', name: 'Сан-Хосе', fullName: 'San Jose Sharks', city: 'San Jose', logoUrl: logo('SJS'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Тихоокеанский', colors: ['#006D75', '#EA7200'] },
  { id: 'SEA', abbr: 'SEA', name: 'Сиэтл', fullName: 'Seattle Kraken', city: 'Seattle', logoUrl: logo('SEA'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Тихоокеанский', colors: ['#001628', '#99D9D9'] },
  { id: 'STL', abbr: 'STL', name: 'Сент-Луис', fullName: 'St. Louis Blues', city: 'St. Louis', logoUrl: logo('STL'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Центральный', colors: ['#002F87', '#FCB514'] },
  { id: 'TBL', abbr: 'TBL', name: 'Тампа-Бэй', fullName: 'Tampa Bay Lightning', city: 'Tampa', logoUrl: logo('TBL'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Атлантический', colors: ['#002868', '#FFFFFF'] },
  { id: 'TOR', abbr: 'TOR', name: 'Торонто', fullName: 'Toronto Maple Leafs', city: 'Toronto', logoUrl: logo('TOR'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Атлантический', colors: ['#00205B', '#FFFFFF'] },
  { id: 'UTA', abbr: 'UTA', name: 'Юта', fullName: 'Utah Mammoth', city: 'Salt Lake City', logoUrl: logo('UTA'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Центральный', colors: ['#6CACE4', '#111111'] },
  { id: 'VAN', abbr: 'VAN', name: 'Ванкувер', fullName: 'Vancouver Canucks', city: 'Vancouver', logoUrl: logo('VAN'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Тихоокеанский', colors: ['#00205B', '#00843D'] },
  { id: 'VGK', abbr: 'VGK', name: 'Вегас', fullName: 'Vegas Golden Knights', city: 'Las Vegas', logoUrl: logo('VGK'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Тихоокеанский', colors: ['#B4975A', '#333F42'] },
  { id: 'WSH', abbr: 'WSH', name: 'Вашингтон', fullName: 'Washington Capitals', city: 'Washington', logoUrl: logo('WSH'), conference: 'east', conferenceLabel: 'Восточная конференция', division: 'Столичный', colors: ['#C8102E', '#041E42'] },
  { id: 'WPG', abbr: 'WPG', name: 'Виннипег', fullName: 'Winnipeg Jets', city: 'Winnipeg', logoUrl: logo('WPG'), conference: 'west', conferenceLabel: 'Западная конференция', division: 'Центральный', colors: ['#041E42', '#AC162C'] }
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
