import type { Message } from '../types.js';

export const CONVERSATION_GAP = 6 * 3_600_000;
export const DAY_MS = 86_400_000;
const NIGHT_END_HOUR = 5;
const DEEP_NIGHT_MESSAGES = 20;

export const dayOf = (at: number): number => Math.floor(at / DAY_MS);
export const isNight = (at: number): boolean => new Date(at).getUTCHours() < NIGHT_END_HOUR;

export function streak(messages: readonly Message[]): { days: number; from: number; to: number } {
  const days = [...new Set(messages.map(m => dayOf(m.at)))];
  let best = { days: 0, from: 0, to: 0 };
  let first = 0;
  days.forEach((day, i) => {
    if (i === 0 || day !== days[i - 1] + 1) first = day;
    const length = day - first + 1;
    if (length > best.days) best = { days: length, from: first * DAY_MS, to: day * DAY_MS };
  });
  return best;
}

export type Silence = { ms: number; from: number; to: number; brokenBy: string };

export function longestSilence(messages: readonly Message[]): Silence | null {
  let best: Silence | null = null;
  for (let i = 1; i < messages.length; i++) {
    const ms = messages[i].at - messages[i - 1].at;
    if (!best || ms > best.ms) best = { ms, from: messages[i - 1].at, to: messages[i].at, brokenBy: messages[i].author! };
  }
  return best;
}

export function conversations(messages: readonly Message[]): Message[][] {
  const all: Message[][] = [];
  for (const message of messages) {
    const current = all[all.length - 1];
    if (current && message.at - current[current.length - 1].at < CONVERSATION_GAP) current.push(message);
    else all.push([message]);
  }
  return all;
}

export function deepNights(messages: readonly Message[]): number {
  const nights = new Map<number, Message[]>();
  for (const m of messages.filter(m => isNight(m.at))) {
    const day = dayOf(m.at);
    const list = nights.get(day);
    if (list) list.push(m);
    else nights.set(day, [m]);
  }
  return [...nights.values()].filter(
    list => list.length >= DEEP_NIGHT_MESSAGES && new Set(list.map(m => m.author)).size >= 2,
  ).length;
}

const median = (values: readonly number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export type ReplyTime = { typical: number | null; record: number | null };

/** A reply is timed from the first unanswered message: how long the other person was kept waiting. */
export function replyTimes(messages: readonly Message[]): Map<string, ReplyTime> {
  const inside = new Map<string, number[]>();
  const record = new Map<string, number>();
  let waitingSince = messages[0]?.at ?? 0;
  for (let i = 1; i < messages.length; i++) {
    const { author, at } = messages[i];
    if (author === messages[i - 1].author) continue;
    const ms = at - waitingSince;
    waitingSince = at;
    record.set(author!, Math.max(ms, record.get(author!) ?? 0));
    if (ms >= CONVERSATION_GAP) continue;
    const list = inside.get(author!);
    if (list) list.push(ms);
    else inside.set(author!, [ms]);
  }
  const names = new Set(messages.map(m => m.author!));
  return new Map([...names].map(n => [n, { typical: median(inside.get(n) ?? []), record: record.get(n) ?? null }]));
}
