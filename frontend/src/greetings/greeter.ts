import { readPref, setText, writePref } from '../ui/dom';
import { readWeather } from '../weather/choice';
import { AFTERNOON } from './afternoon';
import { EARLY } from './early';
import { EVENING } from './evening';
import { LATE } from './late';
import { MORNING } from './morning';
import { fill, type Slot } from './say';
import { BY_WEATHER } from './weather';

const KEY = 'format.greetings';
const REMEMBER = 160;
const WEATHERED = 0.16;
const FROM: ReadonlyArray<[number, Slot]> = [[22, 'late'], [17, 'evening'], [12, 'afternoon'], [8, 'morning'], [4, 'early'], [0, 'late']];
const SAID: Record<Slot, string[]> = { early: EARLY, morning: MORNING, afternoon: AFTERNOON, evening: EVENING, late: LATE };

export const slotOf = (hour: number): Slot => (FROM.find(([from]) => hour >= from) ?? FROM[FROM.length - 1])[1];

function shown(): string[] {
  try {
    const kept: unknown = JSON.parse(readPref(KEY, '[]'));
    return Array.isArray(kept) ? kept.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

export function choose(now: Date, recent: readonly string[], chance: () => number = Math.random): string {
  const hour = SAID[slotOf(now.getHours())], extra = chance() < WEATHERED ? BY_WEATHER[readWeather()] ?? hour : hour;
  const unseen = (pool: string[]): string[] => pool.filter((l) => !recent.includes(l));
  const from = [unseen(extra), unseen(hour), hour].find((pool) => pool.length) ?? hour;
  return from[Math.floor(chance() * from.length)];
}

export class Greeter {
  private line = '';
  private slot: Slot = 'morning';

  constructor(private readonly node: HTMLElement, private readonly name: () => string) {
    this.next();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && slotOf(new Date().getHours()) !== this.slot) this.next(); });
  }

  next(): void {
    const now = new Date(), recent = shown();
    this.slot = slotOf(now.getHours());
    this.line = choose(now, recent);
    writePref(KEY, JSON.stringify([...recent.filter((l) => l !== this.line), this.line].slice(-REMEMBER)));
    this.paint();
  }

  paint(): void { setText(this.node, fill(this.line, this.name())); }
}
