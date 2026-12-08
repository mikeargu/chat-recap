import { redact } from './redact.js';
import { normalize } from './text.js';

export const asObject = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** The object in an AI reply, ignoring any text or code fence around it. */
export function objectIn(reply: string): Record<string, unknown> | null {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  try {
    return asObject(JSON.parse(reply.slice(start, end + 1)));
  } catch {
    return null;
  }
}

/** The object that opens at `start`, or null when it never closes or is not valid JSON. */
export function objectAt(text: string, start: number): Record<string, unknown> | null {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const character = text[i];
    if (inString) {
      if (character === '\\') i++;
      else if (character === '"') inString = false;
    } else if (character === '"') inString = true;
    else if (character === '{') depth++;
    else if (character === '}' && --depth === 0) return objectIn(text.slice(start, i + 1));
  }
  return null;
}

/** Something a person can see: not a joiner, a mark, a filler or a blank. */
const VISIBLE = /(?!\p{Default_Ignorable_Code_Point})[\p{L}\p{N}\p{P}\p{S}]/u;

/** A short, single-line, redacted string; empty when the value is not text or shows nothing. */
export function shortText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  // Normalized first: some characters only become line breaks or spaces then.
  const oneLine = normalize(value).replace(/\s+/g, ' ').trim();
  // The cut must not leave half of a two-unit character behind.
  const cut = redact(oneLine).slice(0, max).replace(/[\uD800-\uDBFF]$/, '');
  return VISIBLE.test(cut) ? cut : '';
}

export const idList = (value: unknown, allowed: ReadonlySet<number>, max: number): number[] =>
  Array.isArray(value)
    ? [...new Set(value.filter((v): v is number => Number.isInteger(v) && allowed.has(v as number)))].slice(0, max)
    : [];
