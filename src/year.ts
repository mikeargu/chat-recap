import { ChatError, type Message } from './types.js';

export const YEAR = 2026;

export type YearChat = {
  year: number;
  messages: readonly Message[];
  events: readonly Message[];
  people: readonly string[];
  isGroup: boolean;
  mayBeTruncated: boolean;
};

/** Unofficial export limits; see the design document. */
const nearCap = (total: number): boolean =>
  (total >= 9_500 && total <= 10_500) || (total >= 38_000 && total <= 42_000);

export function cutYear(all: readonly Message[], year = YEAR): YearChat {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const inside = all.filter(m => m.at >= start && m.at < end).sort((a, b) => a.at - b.at);
  const messages = inside.filter(m => m.kind !== 'system');
  if (messages.length === 0) throw new ChatError(`El chat no tiene mensajes de ${year}.`);
  const counts = new Map<string, number>();
  for (const m of messages) counts.set(m.author!, (counts.get(m.author!) ?? 0) + 1);
  if (counts.size < 2) throw new ChatError(`En ${year} solo escribió una persona.`);
  // Notices are skipped: one on top may carry a date older than the messages that were kept.
  const first = all.find(m => m.kind !== 'system')!;
  return {
    year,
    messages,
    events: inside.filter(m => m.event),
    people: [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name),
    isGroup: counts.size > 2,
    mayBeTruncated: first.at >= start && nearCap(all.length),
  };
}
