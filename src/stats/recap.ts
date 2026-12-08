import type { YearChat } from '../year.js';
import { groupAwards, type Group } from './group.js';
import { personStats, type Person } from './people.js';
import { dayOf, deepNights, longestSilence, streak, type Silence } from './time.js';

/** With fewer messages in the chat, the meter would be mostly chance. */
const MIN_MESSAGES_FOR_METER = 100;

export type Recap = {
  year: number;
  isGroup: boolean;
  mayBeTruncated: boolean;
  total: number;
  activeDays: number;
  first: { id: number; at: number; author: string };
  streak: { days: number; from: number; to: number };
  silence: Silence | null;
  deepNights: number;
  people: Person[];
  meter: { name: string; percent: number }[] | null;
  group: Group | null;
};

/** The first person's part of a signal; nothing when neither has any of it. */
const share = (x: number, y: number): number | null => (x + y > 0 ? x / (x + y) : null);

/** For fun only. Each share is the first person's part of one signal. */
export function interest(people: readonly Person[]): Recap['meter'] {
  const [a, b] = people;
  const shares = [
    share(a.startedConversations, b.startedConversations),
    share(a.chars, b.chars),
    // Faster replies score higher, so each gets the other's waiting time.
    a.typicalReply !== null && b.typicalReply !== null ? share(b.typicalReply, a.typicalReply) : null,
    share(a.love + a.miss, b.love + b.miss),
  ].filter((s): s is number => s !== null);
  if (shares.length === 0) return null;
  const percent = Math.round((shares.reduce((sum, s) => sum + s, 0) / shares.length) * 100);
  return [{ name: a.name, percent }, { name: b.name, percent: 100 - percent }];
}

export function buildRecap(chat: YearChat): Recap {
  const people = personStats(chat);
  const [first] = chat.messages;
  return {
    year: chat.year,
    isGroup: chat.isGroup,
    mayBeTruncated: chat.mayBeTruncated,
    total: chat.messages.length,
    activeDays: new Set(chat.messages.map(m => dayOf(m.at))).size,
    first: { id: first.id, at: first.at, author: first.author! },
    streak: streak(chat.messages),
    silence: longestSilence(chat.messages),
    deepNights: deepNights(chat.messages),
    people,
    meter: !chat.isGroup && chat.messages.length >= MIN_MESSAGES_FOR_METER ? interest(people) : null,
    group: chat.isGroup ? groupAwards(chat, people) : null,
  };
}
