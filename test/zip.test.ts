import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chatTextFromZip } from '../src/readers/zip.js';
import { ChatError } from '../src/types.js';
import { makeZip } from './helpers.js';

test('reads _chat.txt from deflated and stored zips', () => {
  for (const method of [0, 8] as const) {
    const zip = makeZip({ 'foto.jpg': 'x', 'notas.txt': 'otra cosa más larga que el chat', '_chat.txt': 'hola ñ' }, method);
    assert.equal(chatTextFromZip(zip), 'hola ñ');
  }
});

test('falls back to the largest text file', () => {
  assert.equal(chatTextFromZip(makeZip({ 'a.txt': 'x', 'Chat de WhatsApp con Beto.txt': 'el chat' })), 'el chat');
});

test('explains a zip without a chat and a broken file', () => {
  assert.throws(() => chatTextFromZip(makeZip({ 'foto.jpg': 'x' })), ChatError);
  assert.throws(() => chatTextFromZip(Buffer.from('PK nada')), ChatError);
});

const LONG_CHAT = 'linea de un chat inventado '.repeat(20);
const DAMAGED = { constructor: ChatError, message: /dañado/ };

/** Position of the first central directory record. */
const centralAt = (zip: Buffer): number => zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));

test('reports corrupt compressed data as a damaged zip', () => {
  const zip = makeZip({ '_chat.txt': LONG_CHAT });
  const dataStart = 30 + '_chat.txt'.length;
  zip.fill(0xff, dataStart, dataStart + 10);
  assert.throws(() => chatTextFromZip(zip), DAMAGED);
});

test('reports an out-of-range entry offset as a damaged zip', () => {
  const zip = makeZip({ '_chat.txt': LONG_CHAT });
  zip.writeUInt32LE(0xffffffff, centralAt(zip) + 42);
  assert.throws(() => chatTextFromZip(zip), DAMAGED);
});

test('reports a size running past the data as a damaged zip', () => {
  const zip = makeZip({ '_chat.txt': LONG_CHAT }, 0);
  zip.writeUInt32LE(100_000, centralAt(zip) + 20);
  assert.throws(() => chatTextFromZip(zip), DAMAGED);
});

test('picks the largest text by uncompressed size', () => {
  const chat = 'hola '.repeat(500);
  const zip = makeZip({ 'adjunto.txt': 'abcdefghijklmnopqrstuvwxyz0123456789', 'Chat.txt': chat });
  assert.equal(chatTextFromZip(zip), chat);
});

test('ignores macOS metadata entries', () => {
  assert.equal(chatTextFromZip(makeZip({ '__MACOSX/._chat.txt': 'basura', '_chat.txt': 'el chat' })), 'el chat');
});

test('explains a password protected zip', () => {
  const zip = makeZip({ '_chat.txt': LONG_CHAT });
  zip.writeUInt16LE(1, centralAt(zip) + 8);
  assert.throws(() => chatTextFromZip(zip), { constructor: ChatError, message: /contraseña/ });
});

const BIG = 'x'.repeat(500);

test('only a base name that is exactly _chat.txt wins by name', () => {
  assert.equal(chatTextFromZip(makeZip({ 'otro.txt': BIG, 'carpeta/_chat.txt': 'el chat' })), 'el chat');
  for (const name of ['00000005-_chat.txt', 'DOC-viejo_chat.txt']) {
    assert.equal(chatTextFromZip(makeZip({ [name]: 'adjunto', 'Chat.txt': BIG })), BIG, name);
  }
});

test('prefers WhatsApp export names over larger attachments', () => {
  for (const name of ['Chat de WhatsApp con Beto.txt', 'WhatsApp Chat with Beto.txt', 'x/Chat de WhatsApp con Ana.txt']) {
    assert.equal(chatTextFromZip(makeZip({ 'adjunto.txt': BIG, [name]: 'el chat' })), 'el chat', name);
  }
});
