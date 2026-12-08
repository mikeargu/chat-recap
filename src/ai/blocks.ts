import type { Kind, Message } from '../types.js';
import type { YearChat } from '../year.js';
import { MARK, redact } from './redact.js';
import { talksAboutCodes, talksAboutPasswords } from './secrets.js';
import { normalize } from './text.js';

// Measured on a real chat: a reader starts at ~28k tokens and adds ~26k per full part
// it reads, all in one call. 1,500 messages keeps that call near 80k, under the 100k
// above which Haiku costs more.
const BLOCK = { messages: 1_500, chars: 75_000 };
const PART = { messages: 1_000, chars: 50_000 };
const MAX_TEXT = 500;
/** How many messages after a mention a lone word may still be the secret itself. */
const FOLLOW_UP = 2;

const LABELS: Partial<Record<Kind, string>> = {
  audio: '[audio]', sticker: '[sticker]', image: '[foto]', video: '[video]',
  media: '[multimedia]', deleted: '[eliminado]',
};

export type Safe = { id: number; at: number; author: string; text: string };

// Not /\s*\n\s*/g, which is quadratic on long runs of spaces.
const joinLines = (text: string): string =>
  text.split('\n').map(part => part.trim()).filter(Boolean).join(' / ');

/** Cuts without leaving half of a two-unit character behind. */
function shorten(text: string): string {
  if (text.length <= MAX_TEXT) return text;
  const end = /[\uD800-\uDBFF]/.test(text[MAX_TEXT - 1]) ? MAX_TEXT - 1 : MAX_TEXT;
  return `${text.slice(0, end)}…`;
}

/** A password or code is often sent alone, right after someone mentions it. */
function isLoneSecret(texts: readonly string[], index: number): boolean {
  const word = texts[index];
  if (!word || /\s/.test(word)) return false;
  const before = texts.slice(Math.max(0, index - FOLLOW_UP), index);
  return before.some(talksAboutPasswords) || (/\d{3}/.test(word) && before.some(talksAboutCodes));
}

/** Redaction comes before joining and cutting, so neither can leave half a secret behind. */
function safeText(message: Message, hideAll: boolean): string {
  const clean = hideAll ? MARK : shorten(joinLines(redact(message.text)));
  return [LABELS[message.kind], clean].filter(Boolean).join(' ');
}

const shownName = (name: string): string => normalize(name).replace(/\n/g, ' ');

/**
 * The name the AI sees for each person. Unsaved contacts show up as their phone number, so
 * a name with anything to cross out is replaced, and so is one that reads like another's.
 * `others`, people who never wrote (who only left or joined), come after and leave the names
 * of `people` exactly as the AI saw them.
 */
export function shownNames(people: readonly string[], others: readonly string[] = []): Map<string, string> {
  const taken = new Set(people.map(name => shownName(name).toLowerCase()));
  const used = new Set<string>();
  const aliases = new Set<string>();
  let number = 0;
  const nextAlias = (): string => {
    let alias: string;
    do alias = `Persona ${++number}`;
    while (taken.has(alias.toLowerCase()));
    aliases.add(alias.toLowerCase());
    return alias;
  };
  const show = (real: string): string => {
    const name = shownName(real);
    // Aliases avoid every name in `people`, so this last check only ever applies to `others`.
    const isSafe = name.trim() !== '' && redact(name) === name && !used.has(name) && !aliases.has(name.toLowerCase());
    used.add(name);
    return isSafe ? name : nextAlias();
  };
  const names = new Map(people.map(real => [real, show(real)]));
  const rest = others.filter(real => !names.has(real));
  for (const real of rest) taken.add(shownName(real).toLowerCase());
  for (const real of rest) if (!names.has(real)) names.set(real, show(real));
  return names;
}

/** "aliases" leads from each name that was changed back to the real one. */
export function toSafe(chat: YearChat): { messages: Safe[]; aliases: Record<string, string> } {
  const names = shownNames(chat.people);
  const texts = chat.messages.map(m => normalize(m.text).trim());
  return {
    messages: chat.messages.map((m, i) => ({
      id: m.id, at: m.at, author: names.get(m.author!)!, text: safeText(m, isLoneSecret(texts, i)),
    })),
    aliases: Object.fromEntries(
      [...names].filter(([real, shown]) => real !== shown).map(([real, shown]) => [shown, real]),
    ),
  };
}

const two = (value: number): string => String(value).padStart(2, '0');

export function line(m: Safe): string {
  const d = new Date(m.at);
  const when = `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
  return `#${m.id} ${when} ${m.author}: ${m.text}`;
}

/** Consecutive groups that respect a message count and a size, counting line breaks. */
function chunk(lines: readonly string[], limit: { messages: number; chars: number }): string[][] {
  const chunks: string[][] = [];
  let size = 0;
  for (const text of lines) {
    const current = chunks[chunks.length - 1];
    if (current && current.length < limit.messages && size + text.length + 1 <= limit.chars) {
      current.push(text);
      size += text.length + 1;
    } else {
      chunks.push([text]);
      size = text.length;
    }
  }
  return chunks;
}

/** Blocks, one per reader; each block is a list of part files' contents. */
export const blocksOf = (messages: readonly Safe[]): string[][] =>
  chunk(messages.map(line), BLOCK).map(block => chunk(block, PART).map(part => part.join('\n')));
