import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { shownNames } from '../ai/blocks.js';
import type { Saved } from '../ai/choice.js';
import { redact } from '../ai/redact.js';
import type { DateOrder } from '../readers/dates.js';
import { readChat } from '../readers/index.js';
import { buildRecap, type Recap } from '../stats/recap.js';
import type { Message } from '../types.js';
import { cutYear, type YearChat } from '../year.js';
import { OWNER, type Payload } from '../web/model.js';

/** As long as the AI's own texts: a longer first message is cut. */
const MAX_FIRST = 220;
const OTHER_CHAT =
  'Lo que eligió la IA es de otro chat, así que no se usa. Corre /chat-recap de nuevo con este chat.';

/** Cuts to `max` UTF-16 units without splitting a character. */
function cut(text: string, max: number): string {
  let kept = '';
  for (const char of text) {
    if (kept.length + char.length > max) break;
    kept += char;
  }
  return kept;
}

const isPrint = (value: unknown): value is Saved['chat'] =>
  typeof value === 'object' && value !== null
  && typeof (value as Saved['chat']).total === 'number' && typeof (value as Saved['chat']).firstAt === 'number';

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const field = (value: unknown, key: string): unknown =>
  (typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined);

/** Everyone the choice names is someone in this chat: a backstop for a stamp that matches by chance. */
function namesOnly(saved: Partial<Saved>, people: ReadonlySet<string>): boolean {
  const named = [
    ...[saved.funniest, saved.deep, saved.drama].flatMap(m => list(field(m, 'quotes')).map(q => field(q, 'author'))),
    ...list(saved.awards).map(award => field(award, 'name')),
  ];
  return named.every(name => typeof name === 'string' && people.has(name));
}

/** The saved choice, or null when there is none; a file from another chat is never used. */
async function readSaved(outDir: string, chat: YearChat): Promise<Pick<Payload, 'ai' | 'note'>> {
  let text: string;
  try {
    text = await readFile(join(outDir, 'ia.json'), 'utf8');
  } catch {
    return { ai: null, note: null };
  }
  let saved: Partial<Saved> | null = null;
  try {
    saved = JSON.parse(text) as Partial<Saved>;
  } catch {
    // An unreadable file is treated like one from another chat: it is not used.
  }
  // The same stamp "aplicar" saves: the 2026 messages and when the first was sent.
  const stamp = saved?.chat;
  const isSame = isPrint(stamp) && stamp.total === chat.messages.length && stamp.firstAt === chat.messages[0].at;
  return isSame && namesOnly(saved!, new Set(chat.people))
    ? { ai: saved as Saved, note: null }
    : { ai: null, note: OTHER_CHAT };
}

/** The first message with an author and words left after crossing out; notices and photos are passed over. */
function firstWords(messages: readonly Message[]): Payload['first'] {
  for (const m of messages) {
    const text = m.author ? cut(redact(m.text).trim(), MAX_FIRST) : '';
    if (text) return { author: m.author!, at: m.at, text };
  }
  return null;
}

/** The names a card may show, by real name: the AI's own for those who wrote, then those who only came and went. */
function shownOf(chat: YearChat, recap: Recap): Record<string, string> {
  const others = (recap.group?.door ?? []).map(event => event.who).filter(who => who !== OWNER);
  return Object.fromEntries(shownNames(chat.people, others));
}

/** The group's names are typed by people, so they are crossed out like any message. */
const safeGroup = (group: Recap['group']): Recap['group'] =>
  group && { ...group, names: group.names.map(name => redact(name).replace(/\n/g, ' ')) };

/** Everything the page shows, read again from the chat on this computer. */
export async function buildPayload(path: string, outDir: string, order?: DateOrder): Promise<Payload> {
  const chat = cutYear(await readChat(path, order));
  const built = buildRecap(chat);
  const recap = { ...built, group: safeGroup(built.group) };
  return { recap, shown: shownOf(chat, recap), first: firstWords(chat.messages), ...(await readSaved(outDir, chat)) };
}
