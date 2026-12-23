import { run } from '../engine-client/api';
import type { Sky } from './choice';

export interface Place { name: string; lat: number; lon: number }
export interface LocalNow extends Sky { words: string; place: Place | null; updated: number | null; note: string; again: number | null }

const RETRY = 5 * 60_000;
const SPREAD = 6 * 60_000;
const TOWN = 28;

let now: LocalNow | null = null;
let due = 0;
let asking: Promise<void> | null = null;

export const localNow = (): LocalNow | null => now;
export const localDue = (): number => due;

async function ask(): Promise<void> {
  try {
    now = await run<LocalNow>('weather.now');
    due = now.again === null ? Infinity : Math.max(Date.now() + RETRY, now.again * 1000) + Math.random() * SPREAD;
  } catch {
    due = Date.now() + RETRY;
  }
}

export function askLocal(): Promise<void> {
  asking ??= ask().finally(() => { asking = null; });
  return asking;
}

export async function askFresh(): Promise<void> {
  if (asking) await asking;
  await askLocal();
}

export function forgetLocal(): void { now = null; due = 0; }

export const findPlace = (place: string): Promise<{ matches: Place[]; note: string }> => run('weather.find', { place });
export const keepPlace = (place: Place): Promise<unknown> => run('weather.setPlace', { name: place.name, lat: place.lat, lon: place.lon });
export const dropPlace = (): Promise<unknown> => run('weather.clearPlace');

const clock = (seconds: number): string => new Date(seconds * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

const town = (place: Place): string => {
  const first = /^-?[\d.]+, -?[\d.]+$/.test(place.name) ? place.name : place.name.split(',')[0];
  return first.length > TOWN ? `${first.slice(0, TOWN - 1).trimEnd()}...` : first;
};

export function sayLocal(): string {
  if (!now) return 'asking for the forecast';
  if (!now.place) return 'no town chosen yet, so nothing falls';
  const at = now.updated ? `updated ${clock(now.updated)}` : '';
  if (!now.words) return `nothing falls. ${now.note}`;
  return `${now.words} in ${town(now.place)}${now.weather === 'off' ? ', so nothing falls' : ''}, ${at}${now.note ? `. ${now.note}` : ''}`;
}
