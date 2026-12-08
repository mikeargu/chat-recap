import { inflateRawSync } from 'node:zlib';
import { ChatError } from '../types.js';

const END_SIGNATURE = 0x06054b50;
const ENTRY_SIGNATURE = 0x02014b50;
const MAX_TEXT_BYTES = 200 * 1024 * 1024;
const EXPORT_NAME = /^(Chat de WhatsApp|WhatsApp Chat)/;
const BROKEN = 'El zip está dañado o incompleto. Vuelve a exportar el chat.';

type ZipEntry = { name: string; flags: number; method: number; size: number; fullSize: number; offset: number };

function findEnd(data: Buffer): number {
  const lowest = Math.max(0, data.length - 22 - 0xffff);
  for (let i = data.length - 22; i >= lowest; i--) {
    if (data.readUInt32LE(i) === END_SIGNATURE) return i;
  }
  throw new ChatError(BROKEN);
}

function listEntries(data: Buffer): ZipEntry[] {
  const end = findEnd(data);
  const count = data.readUInt16LE(end + 10);
  const entries: ZipEntry[] = [];
  let at = data.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    if (at + 46 > data.length || data.readUInt32LE(at) !== ENTRY_SIGNATURE) throw new ChatError(BROKEN);
    const nameLength = data.readUInt16LE(at + 28);
    entries.push({
      name: data.toString('utf8', at + 46, at + 46 + nameLength),
      flags: data.readUInt16LE(at + 8),
      method: data.readUInt16LE(at + 10),
      size: data.readUInt32LE(at + 20),
      fullSize: data.readUInt32LE(at + 24),
      offset: data.readUInt32LE(at + 42),
    });
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return entries;
}

function entryBody(data: Buffer, entry: ZipEntry): Buffer {
  const { offset, size } = entry;
  if (offset + 30 > data.length) throw new ChatError(BROKEN);
  const start = offset + 30 + data.readUInt16LE(offset + 26) + data.readUInt16LE(offset + 28);
  if (start + size > data.length) throw new ChatError(BROKEN);
  return data.subarray(start, start + size);
}

function inflate(body: Buffer): Buffer {
  try {
    return inflateRawSync(body, { maxOutputLength: MAX_TEXT_BYTES });
  } catch (cause) {
    throw new ChatError(BROKEN, { cause });
  }
}

const baseName = (entry: ZipEntry): string => entry.name.slice(entry.name.lastIndexOf('/') + 1);

const largest = (entries: readonly ZipEntry[]): ZipEntry | undefined =>
  [...entries].sort((a, b) => b.fullSize - a.fullSize)[0];

function pickChat(entries: readonly ZipEntry[]): ZipEntry | undefined {
  return (
    entries.find(e => baseName(e) === '_chat.txt') ??
    largest(entries.filter(e => EXPORT_NAME.test(baseName(e)))) ??
    largest(entries)
  );
}

export function chatTextFromZip(data: Buffer): string {
  const texts = listEntries(data).filter(
    e => !e.name.startsWith('__MACOSX/') && e.name.toLowerCase().endsWith('.txt'),
  );
  const chosen = pickChat(texts);
  if (!chosen) throw new ChatError('El zip no trae ningún chat en texto.');
  if (chosen.flags & 1) {
    throw new ChatError('El zip está protegido con contraseña. Vuelve a exportar el chat sin contraseña.');
  }
  const body = entryBody(data, chosen);
  if (chosen.method === 0) return body.toString('utf8');
  if (chosen.method === 8) return inflate(body).toString('utf8');
  throw new ChatError('El zip usa una compresión que no se puede leer.');
}
