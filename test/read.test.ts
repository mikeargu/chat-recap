import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseChat, readChat } from '../src/readers/index.js';
import { ChatError } from '../src/types.js';
import { at, makeZip } from './helpers.js';

const line = (rest: string) => `13/01/26, 10:00 - ${rest}`;
const one = (rest: string) => parseChat(line(rest))[0];

test('classifies media, deleted and edited messages', () => {
  const kinds: [string, string][] = [
    ['\u200Eaudio omitido', 'audio'],
    ['\u200Esticker omitted', 'sticker'],
    ['\u200Eimagen omitida', 'image'],
    ['<Multimedia omitido>', 'media'],
    ['PTT-20260113-WA0001.opus (archivo adjunto)', 'audio'],
    ['STK-20260113-WA0002.webp (file attached)', 'sticker'],
    ['\u200E<adjunto: 00000042-PHOTO-2026-01-13-10-00-00.jpg>', 'image'],
    ['Se eliminó este mensaje.', 'deleted'],
    ['You deleted this message', 'deleted'],
  ];
  for (const [body, kind] of kinds) assert.equal(one(`Ana: ${body}`).kind, kind, body);
  assert.equal(one('Ana: ya voy <Se editó este mensaje.>').text, 'ya voy');
});

test('keeps ordinary messages that look like notices', () => {
  const message = one('Ana: Beto salió del grupo');
  assert.equal(message.kind, 'text');
  assert.equal(message.author, 'Ana');
});

test('reads group events from Android and iPhone lines', () => {
  assert.deepEqual(one('Beto salió del grupo').event, { type: 'leave', who: 'Beto' });
  assert.deepEqual(one('Ana añadió a Caro').event, { type: 'join', who: 'Caro' });
  assert.deepEqual(one('Ana eliminó a Beto').event, { type: 'remove', who: 'Beto' });
  assert.deepEqual(one('Ana cambió el asunto a "Los: de siempre"').event, { type: 'rename', who: 'Ana', name: 'Los: de siempre' });
  const iphone = one('Los de siempre: \u200EAna añadió a Caro');
  assert.equal(iphone.kind, 'system');
  assert.equal(iphone.author, null);
});

test('the encryption notice is not a person', () => {
  const notice = one('Beto: \u200ELos mensajes y las llamadas están cifrados de extremo a extremo.');
  assert.equal(notice.kind, 'system');
  assert.equal(notice.author, null);
});

test('matches patterns across non-breaking spaces without rewriting them', () => {
  for (const space of ['\u00A0', '\u202F']) {
    const nb = (text: string) => text.replaceAll(' ', space);
    const after = (author: string, body: string) => one(`${author}: ${body}`);

    assert.equal(after('Ana', nb('Se eliminó este mensaje.')).kind, 'deleted');
    assert.equal(after('Ana', nb('audio omitido')).kind, 'audio');
    assert.equal(after('Ana', nb('<Multimedia omitido>')).kind, 'media');
    const attached = after('Ana', `${nb('IMG-1.jpg (archivo adjunto)')} mi${space}foto`);
    assert.deepEqual([attached.kind, attached.text], ['image', `mi${space}foto`]);
    assert.equal(after('Ana', `ya${space}voy ${nb('<Se editó este mensaje.>')}`).text, `ya${space}voy`);

    const notice = after('Beto', `\u200E${nb('Los mensajes están cifrados de extremo a extremo.')}`);
    assert.deepEqual([notice.kind, notice.author], ['system', null]);

    const who = `Caro${space}Ruiz`;
    const added = one(`Ana${space}añadió${space}a${space}${who}`);
    assert.deepEqual(added.event, { type: 'join', who });
    assert.equal(added.text, `Ana${space}añadió${space}a${space}${who}`);
    const iphone = after('Grupo', `\u200E${who}${space}salió${space}del${space}grupo`);
    assert.deepEqual(iphone.event, { type: 'leave', who });
    const renamed = one(`${nb('Ana cambió el asunto a')}${space}"Los${space}otros"`);
    assert.deepEqual(renamed.event, { type: 'rename', who: 'Ana', name: `Los${space}otros` });

    const plain = after(who, `son 10${space}000`);
    assert.deepEqual([plain.author, plain.text], [who, `son 10${space}000`]);
  }
});

test('reads a zip or a text file and rejects other files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'chat-'));
  await writeFile(join(dir, 'a.zip'), makeZip({ '_chat.txt': line('Ana: hola') }));
  await writeFile(join(dir, 'b.txt'), line('Ana: hola'));
  await writeFile(join(dir, 'c.txt'), 'una lista del súper');
  assert.equal((await readChat(join(dir, 'a.zip')))[0].text, 'hola');
  assert.equal((await readChat(join(dir, 'b.txt')))[0].author, 'Ana');
  await assert.rejects(readChat(join(dir, 'c.txt')), ChatError);
  await assert.rejects(readChat(join(dir, 'no-existe.zip')), ChatError);
});

const dated = (text: string, order?: 'dmy' | 'mdy') =>
  parseChat(text, order).map(m => [m.id, m.at, m.author, m.text]);

test('a line impossible in a day-month chat stays inside the previous message', () => {
  for (const quoted of ['01/13/25, 10:00 - Beto: viejo', '12/25/25, 10:00 - Beto: viejo']) {
    const text = ['13/01/26, 10:00 - Ana: mira', '', quoted, 'fin', '14/01/26, 11:00 - Beto: ya'].join('\n');
    assert.deepEqual(dated(text), [
      [0, at('2026-01-13 10:00'), 'Ana', `mira\n\n${quoted}\nfin`],
      [1, at('2026-01-14 11:00'), 'Beto', 'ya'],
    ]);
  }
});

test('a line impossible in a month-day chat stays inside the previous message', () => {
  const quoted = '25/12/25, 10:00 - Beto: viejo';
  const text = ['01/13/26, 10:00 - Ana: mira', quoted, '01/14/26, 11:00 - Beto: ya'].join('\r\n');
  assert.deepEqual(dated(text), [
    [0, at('2026-01-13 10:00'), 'Ana', `mira\n${quoted}`],
    [1, at('2026-01-14 11:00'), 'Beto', 'ya'],
  ]);
});

test('an impossible line with no previous message is dropped', () => {
  const text = [
    '01/13/25, 10:00 - Beto: suelto',
    'su segunda línea',
    '13/01/26, 10:00 - Ana: uno',
    '14/01/26, 10:00 - Beto: dos',
    '15/01/26, 10:00 - Ana: tres',
  ].join('\n');
  assert.deepEqual(dated(text), [
    [0, at('2026-01-13 10:00'), 'Ana', 'uno'],
    [1, at('2026-01-14 10:00'), 'Beto', 'dos'],
    [2, at('2026-01-15 10:00'), 'Ana', 'tres'],
  ]);
});

const numbered = (good: number, bad: string) =>
  [...Array.from({ length: good }, (_, i) => `${i + 1}/01/26, 10:00 - Ana: x`), bad].join('\n');

test('a given order tolerates up to 10% of impossible dates', () => {
  const found = parseChat(numbered(9, '01/13/26, 10:00 - Beto: y'), 'dmy');
  assert.equal(found.length, 9);
  assert.equal(found[8].at, at('2026-01-09 10:00'));
  assert.equal(found[8].text, 'x\n01/13/26, 10:00 - Beto: y');
});

test('a given order with more than 10% of impossible dates is rejected', () => {
  const wrong = (error: unknown) =>
    error instanceof ChatError && /orden de las fechas parece equivocado/i.test(error.message);
  assert.throws(() => parseChat(numbered(8, '01/13/26, 10:00 - Beto: y'), 'dmy'), wrong);
  assert.throws(() => parseChat('13/01/26, 10:00 - Ana: x', 'mdy'), wrong);
});

test('drops a stretch the export repeats from an earlier time', () => {
  const text = [
    '13/01/26, 10:00 - Ana: hola',
    '13/01/26, 10:01 - Beto: qué tal',
    '13/01/26, 10:02 - Ana: bien',
    '13/01/26, 10:00 - Ana: hola',
    '13/01/26, 10:01 - Beto: qué tal',
    '13/01/26, 10:03 - Beto: va',
  ].join('\n');
  const messages = parseChat(text);
  assert.deepEqual(messages.map(m => m.text), ['hola', 'qué tal', 'bien', 'va']);
  assert.deepEqual(messages.map(m => m.id), [0, 1, 2, 3]);
});

test('keeps the same message sent twice in the same minute', () => {
  const text = ['13/01/26, 10:00 - Ana: jaja', '13/01/26, 10:00 - Ana: jaja'].join('\n');
  assert.equal(parseChat(text).length, 2);
});

test('keeps a message out of order that is not a copy', () => {
  const text = [
    '13/01/26, 10:00 - Ana: hola',
    '13/01/26, 10:05 - Beto: hey',
    '13/01/26, 10:01 - Ana: otra cosa',
  ].join('\n');
  assert.equal(parseChat(text).length, 3);
});

test('drops a repeated attachment even when the copy names its file differently', () => {
  const text = [
    '13/01/26, 10:00 - Ana: ‎<adjunto: 00000042-PHOTO-2026-01-13-10-00-00.jpg>',
    '13/01/26, 10:02 - Ana: bien',
    '13/01/26, 10:00 - Ana: ‎<adjunto: 00000099-PHOTO-2026-01-13-10-00-00.jpg>',
    '13/01/26, 10:03 - Beto: va',
  ].join('\n');
  assert.deepEqual(parseChat(text).map(m => m.kind), ['image', 'text', 'text']);
});
