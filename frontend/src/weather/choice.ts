import { readPref, writePref } from '../ui/dom';
import type { UiIcon } from '../ui/icons-ft';

export type Weather = 'off' | 'snow' | 'hail' | 'rain' | 'thunder' | 'fog' | 'leaves' | 'blossom' | 'fireflies';
export type Level = 'light' | 'steady' | 'heavy' | 'storm';
export interface Sky { weather: Weather; level: Level }

const levels = (light: string, steady: string, heavy: string, storm: string): Record<Level, string> => ({ light, steady, heavy, storm });

export const WEATHERS: ReadonlyArray<{ id: Weather; label: string; icon: UiIcon; desc: string; levels: Record<Level, string> }> = [
  { id: 'off', label: 'Off', icon: 'close', desc: 'Nothing falls', levels: levels('Light', 'Steady', 'Heavy', 'Storm') },
  { id: 'snow', label: 'Snow', icon: 'snow', desc: 'Settles; sweep it to roll a snowball', levels: levels('Flurries', 'Steady snow', 'Heavy snow', 'Blizzard') },
  { id: 'hail', label: 'Hail', icon: 'hail', desc: 'Bounces off the message box', levels: levels('A few stones', 'Steady hail', 'Heavy hail', 'Hailstorm') },
  { id: 'rain', label: 'Rain', icon: 'rain', desc: 'Pools below; parts around the pointer', levels: levels('Drizzle', 'Steady rain', 'Heavy rain', 'Downpour') },
  { id: 'thunder', label: 'Thunderstorm', icon: 'thunder', desc: 'Rain with a soft glow far away', levels: levels('Far away', 'Passing by', 'Close', 'Overhead') },
  { id: 'fog', label: 'Fog', icon: 'fog', desc: 'Mists the edges; wipe it or draw in it', levels: levels('Haze', 'Mist', 'Thick fog', 'Pea soup') },
  { id: 'leaves', label: 'Autumn leaves', icon: 'leaves', desc: 'Pile up; swipe to scatter them', levels: levels('A few leaves', 'Steady fall', 'Windy', 'Gale') },
  { id: 'blossom', label: 'Cherry blossom', icon: 'blossom', desc: 'Petals float on still water', levels: levels('A few petals', 'In bloom', 'Full bloom', 'Petal storm') },
  { id: 'fireflies', label: 'Fireflies', icon: 'fireflies', desc: 'Gather by a resting pointer', levels: levels('A few', 'A warm night', 'Many', 'Midsummer') },
];

export const LEVELS: ReadonlyArray<{ id: Level; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'steady', label: 'Steady' },
  { id: 'heavy', label: 'Heavy' },
  { id: 'storm', label: 'Storm' },
];

export const levelName = (weather: Weather, level: Level): string => (WEATHERS.find((w) => w.id === weather) ?? WEATHERS[0]).levels[level];

const KEY = 'format.weather';
const LEVEL_KEY = 'format.weatherLevel';
const EVENT = 'format:weather';

export const readWeather = (): Weather => WEATHERS.find((w) => w.id === readPref(KEY, 'off'))?.id ?? 'off';
export const readLevel = (): Level => LEVELS.find((l) => l.id === readPref(LEVEL_KEY, 'steady'))?.id ?? 'steady';
export const readSky = (): Sky => ({ weather: readWeather(), level: readLevel() });

export function skyLabel({ weather, level }: Sky): string {
  const at = WEATHERS.find((w) => w.id === weather) ?? WEATHERS[0];
  return at.id === 'off' ? at.label : `${at.label}, ${at.levels[level].toLowerCase()}`;
}

const tell = (): void => { document.dispatchEvent(new CustomEvent<Sky>(EVENT, { detail: readSky() })); };

export function setWeather(weather: Weather): void {
  if (weather === readWeather()) return;
  writePref(KEY, weather);
  tell();
}

export function setLevel(level: Level): void {
  if (level === readLevel()) return;
  writePref(LEVEL_KEY, level);
  tell();
}

export function onSky(fn: (sky: Sky) => void): void {
  document.addEventListener(EVENT, (e) => fn((e as CustomEvent<Sky>).detail));
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === LEVEL_KEY) fn(readSky()); });
}
