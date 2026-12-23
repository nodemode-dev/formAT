import type { Weather } from './choice';

type Climate = 'north' | 'south' | 'warm';
type Season = 'winter' | 'spring' | 'summer' | 'autumn';
type Part = 'early' | 'morning' | 'afternoon' | 'evening' | 'night';
type Odds = Partial<Record<Weather, number>>;

const PARTS: Record<Part, { until: number; word: string }> = {
  early: { until: 9, word: 'early morning' },
  morning: { until: 13, word: 'morning' },
  afternoon: { until: 17, word: 'afternoon' },
  evening: { until: 21, word: 'evening' },
  night: { until: 29, word: 'night' },
};

const SEASONS: Season[] = ['winter', 'spring', 'summer', 'autumn'];

const ODDS: Record<Season | 'warm', Record<Part, Odds>> = {
  winter: {
    early: { snow: 6, fog: 3, hail: 1 },
    morning: { snow: 7, fog: 2, hail: 1 },
    afternoon: { snow: 8, hail: 1, off: 1 },
    evening: { snow: 7, lanterns: 2, campfire: 1 },
    night: { snow: 5, aurora: 3, night: 2 },
  },
  spring: {
    early: { blossom: 6, rain: 3, fog: 1 },
    morning: { blossom: 6, meadow: 2, rain: 2 },
    afternoon: { blossom: 4, meadow: 3, rain: 2, hail: 1 },
    evening: { blossom: 6, rain: 3, off: 1 },
    night: { blossom: 3, rain: 3, night: 4 },
  },
  summer: {
    early: { meadow: 5, off: 2, fog: 2, rain: 1 },
    morning: { meadow: 7, rain: 2, off: 1 },
    afternoon: { meadow: 4, rain: 2, thunder: 2, off: 2 },
    evening: { campfire: 3, lanterns: 2, rain: 2, thunder: 2, off: 1 },
    night: { fireflies: 6, night: 3, thunder: 1 },
  },
  autumn: {
    early: { fog: 6, leaves: 3, rain: 1 },
    morning: { leaves: 7, rain: 2, fog: 1 },
    afternoon: { leaves: 8, rain: 2 },
    evening: { leaves: 4, campfire: 3, rain: 3 },
    night: { leaves: 3, rain: 3, night: 2, campfire: 2 },
  },
  warm: {
    early: { blossom: 4, meadow: 3, rain: 3 },
    morning: { meadow: 4, blossom: 3, rain: 3 },
    afternoon: { rain: 4, thunder: 4, meadow: 2 },
    evening: { lanterns: 3, rain: 3, thunder: 2, blossom: 2 },
    night: { fireflies: 5, night: 3, rain: 1, thunder: 1 },
  },
};

const zones = (areas: Record<string, string>): Set<string> => new Set(Object.entries(areas).flatMap(([area, names]) => names.split(' ').map((n) => `${area}/${n}`)));

const SOUTH = zones({
  Africa: 'Gaborone Johannesburg Maputo Maseru Mbabane Windhoek',
  America: 'Asuncion Buenos_Aires Catamarca Cordoba Coyhaique Jujuy Mendoza Montevideo Punta_Arenas Rosario Santiago Sao_Paulo',
  Atlantic: 'South_Georgia Stanley',
  Australia: 'ACT Adelaide Brisbane Broken_Hill Canberra Currie Eucla Hobart LHI Lord_Howe Melbourne NSW Perth Queensland South Sydney Tasmania Victoria West Yancowinna',
  Brazil: 'East',
  Chile: 'Continental EasterIsland',
  Indian: 'Kerguelen',
  Pacific: 'Auckland Chatham Easter Norfolk',
});

const TEMPERATE = zones({
  Africa: 'Algiers Cairo Casablanca Ceuta Tripoli Tunis',
  Atlantic: 'Azores Bermuda Canary Faeroe Faroe Jan_Mayen Madeira Reykjavik',
});

const WARM = zones({
  America: 'Anguilla Antigua Araguaina Aruba Bahia Bahia_Banderas Barbados Belem Belize Boa_Vista Bogota Campo_Grande Cancun Caracas Cayenne Cayman Costa_Rica Cuiaba Curacao Dominica Eirunepe El_Salvador Fortaleza Grand_Turk Grenada Guadeloupe Guatemala Guayaquil Guyana Havana Jamaica Kralendijk La_Paz Lima Lower_Princes Maceio Managua Manaus Marigot Martinique Mazatlan Merida Mexico_City Montserrat Nassau Noronha Panama Paramaribo Port-au-Prince Port_of_Spain Porto_Acre Porto_Velho Puerto_Rico Recife Rio_Branco Santarem Santo_Domingo St_Barthelemy St_Kitts St_Lucia St_Thomas St_Vincent Tegucigalpa Tortola Virgin',
  Asia: 'Aden Bahrain Bangkok Brunei Calcutta Colombo Dacca Dhaka Dili Dubai Ho_Chi_Minh Hong_Kong Jakarta Jayapura Karachi Kolkata Kuala_Lumpur Kuching Kuwait Macao Macau Makassar Manila Muscat Phnom_Penh Pontianak Qatar Rangoon Riyadh Saigon Singapore Taipei Ujung_Pandang Vientiane Yangon',
  Australia: 'Darwin Lindeman North',
});

const climateOf = (zone: string): Climate => {
  if (SOUTH.has(zone) || zone.startsWith('America/Argentina/') || zone.startsWith('Antarctica/') || zone.startsWith('NZ')) return 'south';
  if (WARM.has(zone) || (/^(Africa|Atlantic|Indian|Pacific)\//.test(zone) && !TEMPERATE.has(zone))) return 'warm';
  return 'north';
};

const partOf = (hour: number): Part => (Object.keys(PARTS) as Part[]).find((p) => (hour < 5 ? hour + 24 : hour) < PARTS[p].until) ?? 'night';

const chance = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export interface Pick { weather: Weather; why: string; until: number }

export function pickFor(now: Date, seed: string, zone: string): Pick {
  const hour = now.getHours(), part = partOf(hour), climate = climateOf(zone);
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (hour < 5 ? 1 : 0));
  const until = new Date(day.getFullYear(), day.getMonth(), day.getDate(), PARTS[part].until).getTime();
  const season = SEASONS[Math.floor(((day.getMonth() + (climate === 'south' ? 7 : 1)) % 12) / 3)];
  const odds = Object.entries(ODDS[climate === 'warm' ? 'warm' : season][part]) as Array<[Weather, number]>;
  let at = chance(`${seed} ${day.getFullYear()}-${day.getMonth()}-${day.getDate()} ${part}`) * odds.reduce((sum, [, n]) => sum + n, 0);
  const weather = (odds.find(([, n]) => (at -= n) < 0) ?? odds[0])[0];
  const word = PARTS[part].word, about = climate === 'warm' ? `warm ${word}` : part === 'early' ? `early ${season} morning` : `${season} ${word}`;
  return { weather, why: `it is ${/^[aeiou]/.test(about) ? 'an' : 'a'} ${about}`, until };
}

export const zoneHere = (): string => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''; } catch { return ''; }
};
