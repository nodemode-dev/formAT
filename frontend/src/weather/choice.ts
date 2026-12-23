import { readPref, writePref } from '../ui/dom';
import type { UiIcon } from '../ui/icons-ft';

export type Weather = 'off' | 'snow' | 'rain';
export type Level = 'light' | 'steady' | 'heavy' | 'storm';
export interface Sky { weather: Weather; level: Level }

export const WEATHERS: ReadonlyArray<{ id: Weather; label: string; icon: UiIcon; desc: string }> = [
  { id: 'off', label: 'Off', icon: 'close', desc: 'Nothing falls' },
  { id: 'snow', label: 'Snow', icon: 'snow', desc: 'Settles; sweep it to roll a snowball' },
  { id: 'rain', label: 'Rain', icon: 'rain', desc: 'Pools below; parts around the pointer' },
];

export const LEVELS: ReadonlyArray<{ id: Level; label: string; snow: string; rain: string }> = [
  { id: 'light', label: 'Light', snow: 'Flurries', rain: 'Drizzle' },
  { id: 'steady', label: 'Steady', snow: 'Steady snow', rain: 'Steady rain' },
  { id: 'heavy', label: 'Heavy', snow: 'Heavy snow', rain: 'Heavy rain' },
  { id: 'storm', label: 'Storm', snow: 'Blizzard', rain: 'Downpour' },
];

const KEY = 'format.weather';
const LEVEL_KEY = 'format.weatherLevel';
const EVENT = 'format:weather';

export const readWeather = (): Weather => WEATHERS.find((w) => w.id === readPref(KEY, 'off'))?.id ?? 'off';
export const readLevel = (): Level => LEVELS.find((l) => l.id === readPref(LEVEL_KEY, 'steady'))?.id ?? 'steady';
export const readSky = (): Sky => ({ weather: readWeather(), level: readLevel() });

export function skyLabel({ weather, level }: Sky): string {
  if (weather === 'off') return 'Off';
  return (LEVELS.find((l) => l.id === level) ?? LEVELS[1])[weather];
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
