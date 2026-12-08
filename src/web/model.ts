import type { Choice, Saved } from '../ai/choice.js';
import type { Recap } from '../stats/recap.js';

export type { Choice, Recap, Saved };

/** How the reader names the person who exported the chat in the group's notices ("Saliste"). */
export const OWNER = 'Tú';

export type Layout =
  | { type: 'title'; title: string[] }
  | { type: 'stat'; value: number; suffix: string; unit: string }
  | { type: 'grid'; items: [number | string, string][] }
  | { type: 'bars'; unit: string; items: [string, number][] }
  | { type: 'quotes'; quotes: { label: string; text: string }[] }
  | { type: 'awards'; items: { name: string; title: string }[] }
  | { type: 'list'; items: string[] };

export interface Card { id: string; kicker: string; line: string; isPrivate: boolean; layout: Layout }

/** The words drawn on every card, and the locale for its numbers. */
export interface Chrome { locale: string; footer: string; hiddenTitle: string; hiddenText: string }

/** What the person changes on the page. */
export interface Edits { nicknames: Readonly<Record<string, string>>; removed: readonly string[] }
export const NO_EDITS: Edits = { nicknames: {}, removed: [] };

/** Everything the page needs; built on the person's computer. */
export interface Payload {
  recap: Recap;
  /** For each real name, the one a card may show: unsaved contacts get "Persona N", as the AI saw them. */
  shown: Readonly<Record<string, string>>;
  first: { author: string; at: number; text: string } | null;
  ai: Saved | null;
  note: string | null;
}

export const card = (id: string, kicker: string, line: string, layout: Layout, isPrivate = false): Card =>
  ({ id, kicker, line, layout, isPrivate });

/** How the cards name each person: the nickname given on the page, else the name safe to show. */
export interface Names { nicknames: Readonly<Record<string, string>>; shown: Readonly<Record<string, string>> }

/** Own keys only: a person called "constructor" must not pick up what every object has. */
const own = (record: Readonly<Record<string, string>>, key: string): string =>
  (Object.hasOwn(record, key) ? record[key] : '');

export const nameOf = (names: Names, real: string): string =>
  own(names.nicknames, real).trim() || own(names.shown, real) || real;

/**
 * One nickname row per person a card can name, keyed by the real name and labelled with the
 * safe one. The owner's own notices ("Saliste") never name them, so they get no row.
 */
export function nicknameRows(data: Payload): { real: string; label: string }[] {
  const door = (data.recap.group?.door ?? []).map(event => event.who).filter(who => who !== OWNER);
  const people = [...new Set([...data.recap.people.map(p => p.name), ...door])];
  return people.map(real => ({ real, label: nameOf({ nicknames: {}, shown: data.shown }, real) }));
}
