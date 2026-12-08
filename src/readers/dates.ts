import { ChatError } from '../types.js';
import { isRealDay, type Entry } from './entries.js';

export type DateOrder = 'dmy' | 'mdy';

export class AmbiguousDateError extends ChatError {}

const isYearFirst = (e: Entry): boolean => e.date[0] > 31;

function yearMonthDay(e: Entry, order: DateOrder): [number, number, number] {
  const [a, b, c] = e.date;
  return isYearFirst(e) ? [a, b, c] : order === 'dmy' ? [c, b, a] : [c, a, b];
}

/** False for a line such as 25/12 in a month/day chat, which Date.UTC would roll into another year. */
export const isPossible = (e: Entry, order: DateOrder): boolean => isRealDay(...yearMonthDay(e, order));

export function toTimestamp(e: Entry, order: DateOrder): number {
  const [year, month, day] = yearMonthDay(e, order);
  return Date.UTC(year < 100 ? 2000 + year : year, month - 1, day, e.hour, e.minute, e.second);
}

function backSteps(entries: readonly Entry[], order: DateOrder): number {
  let count = 0;
  let previous = -Infinity;
  for (const entry of entries.filter(e => isPossible(e, order))) {
    const now = toTimestamp(entry, order);
    if (now < previous) count++;
    previous = now;
  }
  return count;
}

const lower = (dmy: number, mdy: number): DateOrder | undefined =>
  dmy === mdy ? undefined : dmy < mdy ? 'dmy' : 'mdy';

export function detectOrder(entries: readonly Entry[]): DateOrder {
  const rest = entries.filter(e => !isYearFirst(e));
  if (rest.length === 0) return 'dmy';
  const impossible = (order: DateOrder): number => rest.filter(e => !isPossible(e, order)).length;
  // The order most lines agree with. On a tie, the export is written in time order.
  const order =
    lower(impossible('dmy'), impossible('mdy')) ?? lower(backSteps(rest, 'dmy'), backSteps(rest, 'mdy'));
  if (order) return order;
  throw new AmbiguousDateError('No se puede saber si las fechas son día/mes o mes/día.');
}
