import { readFile } from 'node:fs/promises';
import { ChatError, type Message } from '../types.js';
import { detectOrder, isPossible, toTimestamp, type DateOrder } from './dates.js';
import { foldEntries, splitEntries, type Entry } from './entries.js';
import { classify, isMarked } from './kinds.js';
import { chatTextFromZip } from './zip.js';

const NOT_A_CHAT =
  'Ese archivo no parece un chat de WhatsApp. En el chat: Más > Exportar chat. ' +
  'En Android elige "Incluir archivos" para distinguir audios y stickers; si no, "Sin archivos" basta.';
/** Above this share of impossible dates, an order given by the caller is taken to be wrong. */
const MAX_IMPOSSIBLE_SHARE = 0.1;
const ORDER_NAMES: Record<DateOrder, string> = { dmy: 'día/mes', mdy: 'mes/día' };

/**
 * A notice we do not recognise sits under the group's name on iPhone. An author who only ever
 * has marked plain text is that group, not a person.
 */
function withoutFalseAuthors(messages: readonly Message[], rests: readonly string[]): Message[] {
  const people = new Set(
    messages.filter((m, i) => m.kind !== 'text' || !isMarked(rests[i])).map(m => m.author),
  );
  return messages.map(m =>
    m.author === null || people.has(m.author) ? m : { ...m, author: null, kind: 'system' },
  );
}

/** The entries whose date exists under the order; the other lines go back into the message text. */
function datedEntries(all: readonly Entry[], used: DateOrder, isGiven: boolean): Entry[] {
  const impossible = all.filter(entry => !isPossible(entry, used)).length;
  if (isGiven && impossible > all.length * MAX_IMPOSSIBLE_SHARE) {
    throw new ChatError(
      `El orden de las fechas parece equivocado: demasiadas no existen como ${ORDER_NAMES[used]}.`,
    );
  }
  return foldEntries(all, entry => isPossible(entry, used));
}

type Read = { rest: string; message: Omit<Message, 'id'> };

/**
 * Some exports write a stretch of the chat twice: time jumps back and the same messages come
 * again, at times with attachments renamed. A message is dropped only when it is earlier than the
 * one kept before it and the same message is already kept. The same one sent twice in a minute stays.
 */
function withoutRepeats(reads: readonly Read[]): Read[] {
  const seen = new Set<string>();
  const kept: Read[] = [];
  let last = -Infinity;
  for (const read of reads) {
    const key = JSON.stringify(read.message);
    if (read.message.at < last && seen.has(key)) continue;
    seen.add(key);
    kept.push(read);
    last = Math.max(last, read.message.at);
  }
  return kept;
}

export function parseChat(text: string, order?: DateOrder): Message[] {
  const all = splitEntries(text);
  if (all.length === 0) throw new ChatError(NOT_A_CHAT);
  const used = order ?? detectOrder(all);
  const reads = datedEntries(all, used, order !== undefined).map(entry => ({
    rest: entry.rest,
    message: { at: toTimestamp(entry, used), ...classify(entry.rest) },
  }));
  const kept = withoutRepeats(reads);
  const messages = kept.map((read, id) => ({ id, ...read.message }));
  return withoutFalseAuthors(messages, kept.map(read => read.rest));
}

export async function readChat(path: string, order?: DateOrder): Promise<Message[]> {
  let data: Buffer;
  try {
    data = await readFile(path);
  } catch (cause) {
    // The path is left out: file names carry contact names.
    throw new ChatError('No se pudo abrir el archivo. Revisa que la ruta esté bien escrita.', { cause });
  }
  const isZip = data.subarray(0, 2).toString('latin1') === 'PK';
  return parseChat(isZip ? chatTextFromZip(data) : data.toString('utf8'), order);
}
