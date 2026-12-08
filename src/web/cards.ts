import type { Moment } from '../ai/choice.js';
import type { Person } from '../stats/people.js';
import {
  clip, MAX_BARS, MAX_GRID, MAX_LABEL, MAX_LINE, MAX_QUOTE, MAX_QUOTES, MAX_SHARED_QUOTE, quoteLabel, renamed, who, worded,
} from './card-text.js';
import { awards, door, duo, ignored, killer, loudest, names, owl, reviver } from './cards-group.js';
import { duration, monthEs } from './format.js';
import type { Card, Edits, Layout, Names, Payload } from './model.js';

export type Builder = (data: Payload, naming: Names) => Card | null;

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** From this long on, a silence is counted in days. */
const SILENCE_IN_DAYS = 2 * DAY;
/** A shorter silence is just a night's sleep, not a card. */
const MIN_SILENCE = 12 * HOUR;

/** "1 madrugada", "7 madrugadas". */
const counted = (value: number, one: string, many: string): string => (value === 1 ? one : many);

type Grid = Extract<Layout, { type: 'grid' }>['items'];
type Quotes = Extract<Layout, { type: 'quotes' }>['quotes'];
type Metric = [label: string, value: (p: Person) => number];

/** The person with the most of something; the first one on a tie. */
const most = (people: readonly Person[], value: (p: Person) => number): Person | undefined =>
  people.reduce<Person | undefined>((best, p) => (!best || value(p) > value(best) ? p : best), undefined);

const sum = (people: readonly Person[], value: (p: Person) => number): number =>
  people.reduce((total, p) => total + value(p), 0);

/** In a chat of two, each metric for each person; in a group, each metric added up for everyone. */
function tally(data: Payload, naming: Names, metrics: readonly Metric[]): Grid {
  const { people, isGroup } = data.recap;
  const items: Grid = isGroup
    ? metrics.map(([label, value]): Grid[number] => [sum(people, value), label])
    : metrics.flatMap(([label, value]) => people.map((p): Grid[number] => [value(p), clip(`${label} de ${who(naming, p.name)}`, MAX_LABEL)]));
  return items.slice(0, MAX_GRID);
}

const hasAny = (items: Grid): boolean => items.some(([value]) => typeof value === 'number' && value > 0);

const barsOf = (naming: Names, unit: string, people: readonly Person[], value: (p: Person) => number): Layout =>
  ({ type: 'bars', unit, items: people.slice(0, MAX_BARS).map(p => [who(naming, p.name), value(p)]) });

// Where the quotes layout draws when there is more than one: 68 px type, 4 lines each at most.
const QUOTES_TOP = 520;
const QUOTES_BOTTOM = 1_480;
const QUOTE_LINE = 85;
const QUOTE_GAP = 90;
const QUOTE_LINES = 4;
const CHARS_PER_LINE = 20;

/** As many quotes, up to four, as the layout can draw above the line of the card; always the first. */
function fitting(quotes: Quotes): Quotes {
  const kept: Quotes = [];
  let top = QUOTES_TOP;
  for (const quote of quotes.slice(0, MAX_QUOTES)) {
    const lines = Math.min(QUOTE_LINES, Math.ceil((quote.text.length + 2) / CHARS_PER_LINE));
    if (kept.length > 0 && top + lines * QUOTE_LINE > QUOTES_BOTTOM) break;
    kept.push(quote);
    top += (lines + 1) * QUOTE_LINE + QUOTE_GAP;
  }
  return kept;
}

function quoted(id: string, moment: Moment, naming: Names, values: Record<string, string> = {}): Card {
  const all = fitting(moment.quotes.map(q => ({ label: quoteLabel(naming, q.author, q.at), text: clip(renamed(naming, q.text), MAX_QUOTE) })));
  const quotes = all.length > 1 ? all.map(q => ({ ...q, text: clip(q.text, MAX_SHARED_QUOTE) })) : all;
  return worded(id, { type: 'quotes', quotes }, { ...values, why: renamed(naming, moment.why) }, true);
}

export const year: Builder = ({ recap }, naming) => {
  const base = worded('year', { type: 'grid', items: [[recap.total, 'mensajes'], [recap.activeDays, 'días hablando']] });
  if (recap.people.length !== 2) return base;
  const [a, b] = recap.people.map(p => who(naming, p.name));
  return { ...base, kicker: clip(`${base.kicker} · ${a} y ${b}`, MAX_LABEL) };
};

export const first: Builder = ({ first: found }, naming) => found && worded('first', {
  type: 'quotes', quotes: [{ label: quoteLabel(naming, found.author, found.at), text: clip(renamed(naming, found.text), MAX_QUOTE) }],
}, {}, true);

export const streak: Builder = ({ recap }) => recap.streak.days > 0
  ? worded('streak', {
    type: 'stat', value: recap.streak.days, suffix: '', unit: counted(recap.streak.days, 'día seguido', 'días seguidos'),
  })
  : null;

export const silence: Builder = ({ recap }, naming) => {
  const found = recap.silence;
  if (!found || found.ms < MIN_SILENCE) return null;
  const inDays = found.ms >= SILENCE_IN_DAYS;
  const value = inDays ? Math.round(found.ms / DAY) : Math.max(1, Math.round(found.ms / HOUR));
  const unit = inDays ? counted(value, 'día', 'días') : counted(value, 'hora', 'horas');
  return worded('silence', { type: 'stat', value, suffix: '', unit }, { a: who(naming, found.brokenBy) });
};

export const starts: Builder = ({ recap }, naming) => {
  const leader = most(recap.people, p => p.startedConversations);
  if (!leader || leader.startedConversations === 0) return null;
  const layout = barsOf(naming, 'pláticas empezadas', recap.people, p => p.startedConversations);
  return worded('starts', layout, { a: who(naming, leader.name) });
};

export const replies: Builder = ({ recap }, naming) => {
  const times: [string, (p: Person) => number | null][] = [['tardanza típica', p => p.typicalReply], ['récord', p => p.recordReply]];
  const items: Grid = times.flatMap(([label, value]) => recap.people.flatMap((p): Grid => {
    const ms = value(p);
    return ms === null ? [] : [[duration(ms), clip(`${label} de ${who(naming, p.name)}`, MAX_LABEL)]];
  }));
  return items.length ? worded('replies', { type: 'grid', items: items.slice(0, MAX_GRID) }) : null;
};

export const length: Builder = ({ recap }, naming) => {
  const leader = most(recap.people, p => p.averageLength);
  if (!leader || leader.averageLength === 0) return null;
  const layout = barsOf(naming, 'letras por mensaje', recap.people, p => p.averageLength);
  return worded('length', layout, { a: who(naming, leader.name) });
};

export const nights: Builder = ({ recap }) => recap.deepNights > 0
  ? worded('nights', {
    type: 'stat', value: recap.deepNights, suffix: '', unit: counted(recap.deepNights, 'madrugada', 'madrugadas'),
  })
  : null;

/** The emoji that ranks highest across everyone's top three. */
function topEmoji(people: readonly Person[]): string | null {
  const scores = new Map<string, number>();
  for (const p of people) p.topEmojis.forEach((e, i) => scores.set(e, (scores.get(e) ?? 0) + 3 - i));
  const [best] = [...scores].sort((a, b) => b[1] - a[1]);
  return best?.[0] ?? null;
}

export const vocabulary: Builder = (data, naming) => {
  const items = tally(data, naming, [['risas', p => p.laughs], ['groserías', p => p.curses]]);
  const emoji = topEmoji(data.recap.people);
  if (!hasAny(items) && !emoji) return null;
  const card = worded('vocabulary', { type: 'grid', items }, { emoji: emoji ?? '' });
  return emoji ? card : { ...card, line: '' };
};

export const affection: Builder = (data, naming) => {
  const items = tally(data, naming, [['cursilerías', p => p.love + p.miss], ['perdones', p => p.sorry]]);
  return hasAny(items) ? worded('affection', { type: 'grid', items }) : null;
};

const total = (id: 'plans' | 'gossip', one: string, many: string): Builder => ({ recap }) => {
  const value = sum(recap.people, p => p[id]);
  return value > 0 ? worded(id, { type: 'stat', value, suffix: '', unit: counted(value, one, many) }) : null;
};

export const plans = total('plans', 'plan', 'planes');
export const gossip = total('gossip', 'chisme', 'chismes');

export const regret: Builder = (data, naming) => {
  const items = tally(data, naming, [['borrados', p => p.deleted], ['audios', p => p.audios]]);
  return hasAny(items) ? worded('regret', { type: 'grid', items }) : null;
};

export const deep: Builder = ({ ai }, naming) => (ai?.deep ? quoted('deep', ai.deep, naming) : null);
export const funniest: Builder = ({ ai }, naming) => (ai?.funniest ? quoted('funniest', ai.funniest, naming) : null);
export const drama: Builder = ({ ai }, naming) =>
  (ai?.drama ? quoted('drama', ai.drama, naming, { month: monthEs(ai.drama.month) }) : null);

export const meter: Builder = ({ recap }, naming) => recap.meter && worded('meter', {
  type: 'bars', unit: '% de interés', items: recap.meter.map(m => [who(naming, m.name), m.percent]),
});

export const verdict: Builder = ({ ai }, naming) => ai?.verdict
  ? worded('verdict', { type: 'title', title: [clip(renamed(naming, ai.verdict.title), MAX_LABEL)] }, {
    text: clip(renamed(naming, ai.verdict.text), MAX_LINE),
  })
  : null;

const TWO: readonly Builder[] = [
  year, first, streak, silence, starts, replies, length, nights, deep, vocabulary,
  affection, plans, gossip, regret, funniest, drama, meter, verdict,
];

const GROUP: readonly Builder[] = [
  year, first, streak, loudest, killer, reviver, ignored, owl, duo, nights, deep,
  vocabulary, affection, plans, gossip, regret, door, names, funniest, drama, awards, verdict,
];

/** The cards of the recap, in order, without the ones that have no data or were removed. */
export function buildDeck(data: Payload, edits: Edits): Card[] {
  const naming: Names = { nicknames: edits.nicknames, shown: data.shown };
  return (data.recap.isGroup ? GROUP : TWO)
    .map(build => build(data, naming))
    .filter((c): c is Card => c !== null && !edits.removed.includes(c.id));
}
