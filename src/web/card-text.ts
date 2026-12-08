import { dateEs, timeEs } from './format.js';
import { card, nameOf, type Card, type Layout, type Names } from './model.js';
import { ES } from './words.js';

/** The most text each part of a card can hold. */
export const MAX_LINE = 130;
export const MAX_QUOTE = 220;
/** Each quote when the card shows more than one. */
export const MAX_SHARED_QUOTE = 140;
export const MAX_LABEL = 60;

/** The most items each layout draws before running into the line under it. */
export const MAX_GRID = 6;
export const MAX_BARS = 5;
export const MAX_LIST = 6;
export const MAX_QUOTES = 4;

/** Cuts the text to `max` UTF-16 units, "…" included, without splitting a character. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  let kept = '';
  for (const char of [...text]) {
    if (kept.length + char.length > max - 1) break;
    kept += char;
  }
  return `${kept.trimEnd()}…`;
}

/** Puts the data into {a}, {n}, {why} and the rest; unknown keys stay as they are. */
export const fill = (template: string, values: Readonly<Record<string, string>>): string =>
  template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Text with each renamed person under their nickname, whole words only. The AI wrote the names it
 * saw ("Persona 1", or the name as normalized), so both those and the real one are replaced.
 */
export function renamed(naming: Names, text: string): string {
  const changes = new Map<string, string>();
  for (const real of Object.keys(naming.nicknames)) {
    const nickname = naming.nicknames[real].trim();
    const seen = Object.hasOwn(naming.shown, real) ? naming.shown[real] : real;
    for (const name of [real, seen]) {
      if (nickname && name.trim() && name !== nickname && !changes.has(name)) changes.set(name, nickname);
    }
  }
  if (changes.size === 0) return text;
  const names = [...changes.keys()].sort((a, b) => b.length - a.length).map(escaped);
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  return text.replace(pattern, found => changes.get(found) ?? found);
}

/** A person as shown on a card. */
export const who = (naming: Names, real: string): string => clip(nameOf(naming, real), MAX_LABEL);

/** "Ana · 25 de septiembre, 16:30". */
export const quoteLabel = (naming: Names, author: string, at: number): string =>
  clip(`${nameOf(naming, author)} · ${dateEs(at)}, ${timeEs(at)}`, MAX_LABEL);

/** A card with the words of `id`, its blanks filled and everything cut to size. */
export function worded(id: string, layout: Layout, values: Readonly<Record<string, string>> = {}, isPrivate = false): Card {
  const words = ES.cards[id];
  return card(id, clip(fill(words.kicker, values), MAX_LABEL), clip(fill(words.line, values), MAX_LINE), layout, isPrivate);
}
