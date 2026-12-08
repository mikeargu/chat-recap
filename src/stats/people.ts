import type { Kind, Message } from '../types.js';
import type { YearChat } from '../year.js';
import { emojisIn, isAppText, isLaugh, longestLaugh, PHRASES, searchable, type Phrase } from './phrases.js';
import { conversations, isNight, replyTimes } from './time.js';

export type Person = Record<Phrase, number> & {
  name: string;
  messages: number;
  chars: number;
  averageLength: number;
  longestBurst: number;
  nightMessages: number;
  startedConversations: number;
  typicalReply: number | null;
  recordReply: number | null;
  audios: number;
  stickers: number;
  images: number;
  deleted: number;
  laughs: number;
  longestLaugh: string | null;
  topEmojis: string[];
};

/** The most messages in a row from one person inside a single conversation. */
function longestBurst(talks: readonly Message[][], name: string): number {
  let best = 0;
  for (const talk of talks) {
    let run = 0;
    for (const m of talk) {
      run = m.author === name ? run + 1 : 0;
      best = Math.max(best, run);
    }
  }
  return best;
}

function topThree(values: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([value]) => value);
}

type TextStats = Record<Phrase, number> &
  Pick<Person, 'chars' | 'averageLength' | 'laughs' | 'longestLaugh' | 'topEmojis'>;

function textStats(texts: readonly string[]): TextStats {
  const searched = texts.map(searchable);
  const said = (phrase: Phrase) => searched.filter(t => PHRASES[phrase].test(t)).length;
  const chars = texts.reduce((sum, t) => sum + [...t].length, 0);
  const laughs = texts.map(longestLaugh).filter((l): l is string => l !== null);
  return {
    chars,
    averageLength: texts.length ? Math.round(chars / texts.length) : 0,
    laughs: texts.filter(isLaugh).length,
    longestLaugh: [...laughs].sort((a, b) => b.length - a.length)[0] ?? null,
    topEmojis: topThree(texts.flatMap(emojisIn)),
    love: said('love'),
    miss: said('miss'),
    sorry: said('sorry'),
    plans: said('plans'),
    gossip: said('gossip'),
    curses: said('curses'),
  };
}

export function personStats(chat: YearChat): Person[] {
  const talks = conversations(chat.messages);
  const replies = replyTimes(chat.messages);
  return chat.people.map(name => {
    const own = chat.messages.filter(m => m.author === name);
    const ofKind = (kind: Kind) => own.filter(m => m.kind === kind).length;
    return {
      name,
      messages: own.length,
      longestBurst: longestBurst(talks, name),
      nightMessages: own.filter(m => isNight(m.at)).length,
      startedConversations: talks.filter(t => t[0].author === name).length,
      typicalReply: replies.get(name)?.typical ?? null,
      recordReply: replies.get(name)?.record ?? null,
      audios: ofKind('audio'),
      stickers: ofKind('sticker'),
      images: ofKind('image'),
      deleted: ofKind('deleted'),
      ...textStats(own.map(m => m.text).filter(t => t && !isAppText(t))),
    };
  });
}
