export type Slot = 'early' | 'morning' | 'afternoon' | 'evening' | 'late';

export const lines = (text: string): string[] => text.trim().split('\n').map((l) => l.trim());

export function fill(line: string, name: string): string {
  const said = name.trim().replace(/\s+/g, ' '), short = said.length > 24 ? said.split(' ')[0].slice(0, 24) : said;
  if (short) return line.replace(/\{name\}/g, () => short);
  return line.replace(/^\{name\}, (.)/, (_, first: string) => first.toUpperCase()).replace(/, \{name\}/g, '');
}
