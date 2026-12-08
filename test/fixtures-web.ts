import type { Person } from '../src/stats/people.js';
import type { Recap } from '../src/stats/recap.js';
import type { Payload } from '../src/web/model.js';

export const person = (name: string, over: Partial<Person> = {}): Person => ({
  name, messages: 100, chars: 2_000, averageLength: 20, longestBurst: 3, nightMessages: 10,
  startedConversations: 5, typicalReply: 60_000, recordReply: 3_600_000, audios: 2, stickers: 4, images: 3,
  deleted: 1, laughs: 30, longestLaugh: 'jajajaja', topEmojis: ['💀'], love: 2, miss: 1, sorry: 3,
  plans: 1, gossip: 2, curses: 4, ...over,
}) as Person;

export const recap = (over: Partial<Recap> = {}): Recap => ({
  year: 2026, isGroup: false, mayBeTruncated: false, total: 17_800, activeDays: 58,
  first: { id: 0, at: Date.UTC(2026, 8, 25, 16, 30), author: 'Ana' },
  streak: { days: 32, from: Date.UTC(2026, 9, 12), to: Date.UTC(2026, 10, 12) },
  silence: { ms: 6 * 86_400_000, from: Date.UTC(2026, 8, 25), to: Date.UTC(2026, 9, 1), brokenBy: 'Beto' },
  deepNights: 7,
  people: [person('Ana', { startedConversations: 35, averageLength: 22 }), person('Beto', { startedConversations: 27, averageLength: 24 })],
  meter: [{ name: 'Ana', percent: 65 }, { name: 'Beto', percent: 35 }],
  group: null, ...over,
});

export const moment = (author: string, text: string, why = 'se rieron') =>
  ({ quotes: [{ at: Date.UTC(2026, 10, 3, 2, 15), author, text }], why });

export const payload = (over: Partial<Payload> = {}): Payload => ({
  recap: recap(),
  shown: {},
  first: { author: 'Ana', at: Date.UTC(2026, 8, 25, 16, 30), text: 'hola, soy yo' },
  ai: {
    funniest: moment('Beto', 'no manches'), deep: moment('Ana', 'te quiero un buen'),
    drama: { ...moment('Ana', 'ya no quiero hablar'), month: 11 },
    verdict: { title: 'Cómplices', text: 'Se quieren y no lo dicen.' },
    chat: { total: 17_800, firstAt: Date.UTC(2026, 8, 25, 16, 30) },
  },
  note: null, ...over,
});
