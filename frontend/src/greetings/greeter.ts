import { readPref, setText, writePref } from '../ui/dom';
import { readWeather } from '../weather/choice';
import { BY_DAY, BY_HOUR, BY_WEATHER, type Slot } from './lines';

const KEY = 'format.greetings';
const REMEMBER = 45;
const FROM: ReadonlyArray<[number, Slot]> = [[21, 'night'], [17, 'evening'], [14, 'afternoon'], [12, 'midday'], [8, 'morning'], [5, 'early'], [0, 'small']];

export const slotOf = (hour: number): Slot => (FROM.find(([from]) => hour >= from) ?? FROM[FROM.length - 1])[1];

export function fill(line: string, name: string): string {
  const said = name.trim().replace(/\s+/g, ' '), short = said.length > 24 ? said.split(' ')[0].slice(0, 24) : said;
  if (short) return line.replace(/\{name\}/g, () => short);
  return line.replace(/, \{name\}/g, '');
}

function shown(): string[] {
  try {
    const kept: unknown = JSON.parse(readPref(KEY, '[]'));
    return Array.isArray(kept) ? kept.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

export function choose(now: Date, recent: readonly string[], chance: () => number = Math.random): string {
  const weather = readWeather(), roll = chance();
  const hour = BY_HOUR[slotOf(now.getHours())], extra = weather !== 'off' && roll < 0.18 ? BY_WEATHER[weather] ?? hour : roll > 0.88 ? BY_DAY[now.getDay()] : hour;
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
