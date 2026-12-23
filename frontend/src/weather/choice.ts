import { readPref, writePref } from '../ui/dom';
import type { UiIcon } from '../ui/icons-ft';
import { onAndroid } from '../ui/platform';
import { localNow, sayLocal } from './local';
import { pickFor, zoneHere, type Pick } from './season';

export type Weather = 'off' | 'snow' | 'hail' | 'rain' | 'thunder' | 'fog' | 'leaves' | 'blossom' | 'fireflies' | 'aurora' | 'night' | 'lanterns' | 'campfire' | 'meadow' | 'desert' | 'sea' | 'bubbles';
export type Mode = 'off' | 'auto' | 'local';
export type Choice = Weather | Mode;
export type Level = 'light' | 'steady' | 'heavy' | 'storm';
export interface Sky { weather: Weather; level: Level }
export interface Kind<T extends Choice> { id: T; label: string; short: string; icon: UiIcon; desc: string }

const levels = (light: string, steady: string, heavy: string, storm: string): Record<Level, string> => ({ light, steady, heavy, storm });

export const WEATHERS: ReadonlyArray<Kind<Weather> & { levels: Record<Level, string> }> = [
  { id: 'off', label: 'Off', short: 'Off', icon: 'none', desc: 'Nothing falls', levels: levels('Light', 'Steady', 'Heavy', 'Storm') },
  { id: 'snow', label: 'Snow', short: 'Snow', icon: 'snow', desc: 'Settles; sweep it to roll a snowball', levels: levels('Flurries', 'Steady snow', 'Heavy snow', 'Blizzard') },
  { id: 'hail', label: 'Hail', short: 'Hail', icon: 'hail', desc: 'Bounces off the message box', levels: levels('A few stones', 'Steady hail', 'Heavy hail', 'Hailstorm') },
  { id: 'rain', label: 'Rain', short: 'Rain', icon: 'rain', desc: 'Pools below; parts around the pointer', levels: levels('Drizzle', 'Steady rain', 'Heavy rain', 'Downpour') },
  { id: 'thunder', label: 'Thunderstorm', short: 'Thunder', icon: 'thunder', desc: 'Rain with a soft glow far away', levels: levels('Far away', 'Passing by', 'Close', 'Overhead') },
  { id: 'fog', label: 'Fog', short: 'Fog', icon: 'fog', desc: 'Mists the edges; wipe it or draw in it', levels: levels('Haze', 'Mist', 'Thick fog', 'Pea soup') },
  { id: 'leaves', label: 'Autumn leaves', short: 'Leaves', icon: 'leaves', desc: 'Pile up; swipe to scatter them', levels: levels('A few leaves', 'Steady fall', 'Windy', 'Gale') },
  { id: 'blossom', label: 'Cherry blossom', short: 'Blossom', icon: 'blossom', desc: 'Petals float on still water', levels: levels('A few petals', 'In bloom', 'Full bloom', 'Petal storm') },
  { id: 'fireflies', label: 'Fireflies', short: 'Fireflies', icon: 'fireflies', desc: 'Gather by a resting pointer', levels: levels('A few', 'A warm night', 'Many', 'Midsummer') },
  { id: 'aurora', label: 'Northern lights', short: 'Aurora', icon: 'aurora', desc: 'Stroke the sky and the curtains sway', levels: levels('Faint', 'Glowing', 'Bright', 'Solar storm') },
  { id: 'night', label: 'Night sky', short: 'Night sky', icon: 'night', desc: 'Join the stars; the moon is tonight\'s', levels: levels('City sky', 'Clear night', 'Dark sky', 'Mountain top') },
  { id: 'lanterns', label: 'Paper lanterns', short: 'Lanterns', icon: 'lanterns', desc: 'Rise over still water; nudge them along', levels: levels('A few', 'An evening', 'A crowd', 'Festival') },
  { id: 'campfire', label: 'Campfire', short: 'Campfire', icon: 'campfire', desc: 'Come close and toast a marshmallow', levels: levels('Low coals', 'Crackling', 'Roaring', 'Bonfire') },
  { id: 'meadow', label: 'Meadow', short: 'Meadow', icon: 'meadow', desc: 'Brush a dandelion to send its seeds off', levels: levels('A few', 'In flower', 'Busy', 'High summer') },
  { id: 'desert', label: 'Desert', short: 'Desert', icon: 'desert', desc: 'Draw in the sand; kick the tumbleweed', levels: levels('Still', 'Breezy', 'Windy', 'Sandstorm') },
  { id: 'sea', label: 'Under the sea', short: 'Sea', icon: 'sea', desc: 'Fish part around the pointer', levels: levels('Quiet cove', 'Reef', 'Busy reef', 'Rush hour') },
  { id: 'bubbles', label: 'Soap bubbles', short: 'Bubbles', icon: 'bubbles', desc: 'Push them gently; a quick poke pops one', levels: levels('A few', 'A breeze', 'Many', 'Bubble bath') },
];

const EVERY: ReadonlyArray<Kind<Mode>> = [
  { id: 'off', label: 'Off', short: 'Off', icon: 'none', desc: 'Nothing falls' },
  { id: 'auto', label: 'Auto, by season', short: 'Auto', icon: 'auto', desc: 'Follows the season and the hour, with a little chance' },
  { id: 'local', label: 'Local, a real place', short: 'Local', icon: 'place', desc: 'Follows the real weather in a town you choose' },
];

export const MODES = EVERY.filter((m) => m.id !== 'local' || !onAndroid());

export const FALLING = WEATHERS.filter((w) => w.id !== 'off');
export const CHOICES: ReadonlyArray<Kind<Choice>> = [...MODES, ...FALLING];
export const kindOf = (choice: Choice): Kind<Choice> => CHOICES.find((c) => c.id === choice) ?? MODES[0];

export const LEVELS: ReadonlyArray<{ id: Level; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'steady', label: 'Steady' },
  { id: 'heavy', label: 'Heavy' },
  { id: 'storm', label: 'Storm' },
];

export const levelName = (weather: Weather, level: Level): string => (WEATHERS.find((w) => w.id === weather) ?? WEATHERS[0]).levels[level];

const KEY = 'format.weather';
const LEVEL_KEY = 'format.weatherLevel';
const SEED_KEY = 'format.weatherSeed';
const EVENT = 'format:weather';

let seed = '';
const seedHere = (): string => {
  seed ||= readPref(SEED_KEY, '');
  if (!seed) writePref(SEED_KEY, seed = Math.random().toString(36).slice(2, 10));
  return seed;
};

export const autoNow = (): Pick => pickFor(new Date(), seedHere(), zoneHere());
export const readChoice = (): Choice => CHOICES.find((c) => c.id === readPref(KEY, 'off'))?.id ?? 'off';
export const readLevel = (): Level => LEVELS.find((l) => l.id === readPref(LEVEL_KEY, 'steady'))?.id ?? 'steady';

export function readSky(): Sky {
  const choice = readChoice();
  if (choice === 'local') { const now = localNow(); return { weather: now?.weather ?? 'off', level: now?.level ?? 'steady' }; }
  return { weather: choice === 'auto' ? autoNow().weather : choice, level: readLevel() };
}

export const readWeather = (): Weather => readSky().weather;
export const levelFree = (choice: Choice): boolean => choice !== 'off' && choice !== 'local';

export function sayChoice(choice: Choice): string {
  if (choice === 'local') return sayLocal();
  if (choice !== 'auto') return kindOf(choice).desc;
  const { weather, why } = autoNow();
  return `${weather === 'off' ? 'nothing right now' : kindOf(weather).short.toLowerCase()}, ${why}`;
}

export function skyLabel(): string {
  const choice = readChoice(), { weather, level } = readSky();
  if (choice === 'auto' || choice === 'local') return `${kindOf(choice).short}: ${sayChoice(choice)}`;
  return choice === 'off' ? kindOf(choice).label : `${kindOf(choice).label}, ${levelName(weather, level).toLowerCase()}`;
}

export const tellSky = (): void => { document.dispatchEvent(new CustomEvent<Sky>(EVENT, { detail: readSky() })); };

export function setChoice(choice: Choice): void {
  if (choice === readChoice()) return;
  writePref(KEY, choice);
  tellSky();
}

export function setLevel(level: Level): void {
  if (level === readLevel()) return;
  writePref(LEVEL_KEY, level);
  tellSky();
}

export function onSky(fn: (sky: Sky) => void): void {
  document.addEventListener(EVENT, (e) => fn((e as CustomEvent<Sky>).detail));
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === LEVEL_KEY) fn(readSky()); });
}
