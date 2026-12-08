import type { GroupEvent } from '../types.js';
import type { YearChat } from '../year.js';
import type { Person } from './people.js';
import { CONVERSATION_GAP, conversations } from './time.js';

// Below these, an award would rest on almost nothing.
const MIN_MESSAGES_TO_KILL = 20;
const MIN_SILENCES_TO_KILL = 3;
const MIN_STARTS_TO_BE_IGNORED = 3;
const MIN_UNANSWERED_TO_BE_IGNORED = 2;
const MIN_STARTS_TO_REVIVE = 3;
const MIN_NIGHT_MESSAGES_FOR_OWL = 10;
const MIN_DUO_EXCHANGES = 10;
const IGNORED_AFTER = 3_600_000;
const DUO_GAP = 5 * 60_000;

export type Group = {
  loudest: string | null;
  quietest: string | null;
  killer: string | null;
  reviver: string | null;
  ignored: string | null;
  owl: string | null;
  duo: { people: [string, string]; times: number } | null;
  door: { type: GroupEvent['type']; who: string; at: number }[];
  names: string[];
};

/** The name with the highest score above zero; null when two or more share it. */
function top(names: readonly string[], score: (name: string) => number): string | null {
  const [best, next] = names.map(n => [n, score(n)] as const).sort((a, b) => b[1] - a[1]);
  return best && best[1] > 0 && best[1] !== next?.[1] ? best[0] : null;
}

/** Whose messages are most often followed by a long silence. */
function killer(chat: YearChat): string | null {
  const sent = new Map<string, number>();
  const silenced = new Map<string, number>();
  chat.messages.forEach((m, i) => {
    sent.set(m.author!, (sent.get(m.author!) ?? 0) + 1);
    const next = chat.messages[i + 1];
    if (next && next.at - m.at >= CONVERSATION_GAP) silenced.set(m.author!, (silenced.get(m.author!) ?? 0) + 1);
  });
  const eligible = chat.people.filter(
    n => (sent.get(n) ?? 0) >= MIN_MESSAGES_TO_KILL && (silenced.get(n) ?? 0) >= MIN_SILENCES_TO_KILL,
  );
  return top(eligible, n => (silenced.get(n) ?? 0) / sent.get(n)!);
}

/** Whose conversations most often get no answer within an hour. */
function ignored(chat: YearChat): string | null {
  const talks = conversations(chat.messages);
  const started = (name: string) => talks.filter(t => t[0].author === name);
  const unanswered = (name: string) =>
    started(name).filter(t => !t.some(m => m.author !== name && m.at - t[0].at <= IGNORED_AFTER)).length;
  const eligible = chat.people.filter(
    n => started(n).length >= MIN_STARTS_TO_BE_IGNORED && unanswered(n) >= MIN_UNANSWERED_TO_BE_IGNORED,
  );
  return top(eligible, n => unanswered(n) / started(n).length);
}

/** The pair that most often writes right after each other. */
function duo(chat: YearChat): Group['duo'] {
  const pairs = new Map<string, number>();
  for (let i = 1; i < chat.messages.length; i++) {
    const [a, b] = [chat.messages[i - 1], chat.messages[i]];
    if (a.author === b.author || b.at - a.at >= DUO_GAP) continue;
    const key = JSON.stringify([a.author, b.author].sort());
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
  }
  const [best, next] = [...pairs].sort((a, b) => b[1] - a[1]);
  if (!best || best[1] < MIN_DUO_EXCHANGES || best[1] === next?.[1]) return null;
  return { people: JSON.parse(best[0]) as [string, string], times: best[1] };
}

export function groupAwards(chat: YearChat, people: readonly Person[]): Group {
  const of = (name: string) => people.find(p => p.name === name)!;
  const topCount = (key: 'startedConversations' | 'nightMessages', min: number) =>
    top(chat.people.filter(n => of(n)[key] >= min), n => of(n)[key]);
  return {
    loudest: top(chat.people, n => of(n).messages),
    // The fewer the messages, the higher the score.
    quietest: top(chat.people, n => 1 / of(n).messages),
    killer: killer(chat),
    reviver: topCount('startedConversations', MIN_STARTS_TO_REVIVE),
    ignored: ignored(chat),
    owl: topCount('nightMessages', MIN_NIGHT_MESSAGES_FOR_OWL),
    duo: duo(chat),
    door: chat.events.flatMap(m =>
      m.event && m.event.type !== 'rename' ? [{ type: m.event.type, who: m.event.who, at: m.at }] : []),
    names: chat.events.flatMap(m => (m.event?.name ? [m.event.name] : [])),
  };
}
