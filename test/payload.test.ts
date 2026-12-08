import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { apply, gather, prepare } from '../src/cli/ai.js';
import { buildPayload } from '../src/cli/payload.js';
import { buildDeck } from '../src/web/cards.js';
import { NO_EDITS, nicknameRows } from '../src/web/model.js';
import { makeZip } from './helpers.js';

const PHONE = '+52 1 33 1111 2222';
const GONE = '+52 1 33 9999 8888';
/** A group that opens with a notice and a photo, with an unsaved contact who writes and one who only leaves. */
const GROUP = [
  '[13/01/26, 09:00:00] Anabel creó el grupo "Los primos"',
  '[13/01/26, 10:00:00] Anabel: ‎imagen omitida',
  `[13/01/26, 10:01:00] ${PHONE}: jajaja no manches`,
  '[13/01/26, 10:02:00] Beto: ya llegué',
  '[13/01/26, 10:03:00] Anabel: buenas',
  `[13/01/26, 10:04:00] ${GONE} salió del grupo.`,
  '[13/01/26, 10:05:00] Anabel cambió el nombre del grupo a "Primos 33 1234 5678"',
].join('\n');
const FIRST_AT = Date.UTC(2026, 0, 13, 10, 0, 0);

async function setup(chat = GROUP) {
  const dir = await mkdtemp(join(tmpdir(), 'chat-'));
  const zip = join(dir, 'chat.zip');
  await writeFile(zip, makeZip({ '_chat.txt': chat }));
  const out = join(dir, 'salida');
  await mkdir(out);
  return { zip, out, print: () => {} };
}

test('a choice made by preparar, finalistas and aplicar is kept by the page', async () => {
  const { zip, out, print } = await setup();
  assert.equal(await prepare([zip], print, out), 0);
  const store = JSON.parse(await readFile(join(out, 'ia', 'mensajes.json'), 'utf8'));
  const { id } = store.messages.find((m: { text: string }) => m.text.includes('jajaja'));
  await writeFile(join(out, 'ia', 'candidatos-1.json'), JSON.stringify({ candidates: [{ type: 'funny', ids: [id], why: 'x', score: 8 }] }));
  assert.equal(await gather(print, out), 0);
  await writeFile(join(out, 'ia', 'eleccion.json'), JSON.stringify({
    funniest: { ids: [id], why: 'Persona 1 no para' },
    verdict: { title: 'Primos', text: 'Persona 1 manda.' },
    awards: [{ name: 'Persona 1', title: 'El risueño', why: 'x' }],
  }));
  assert.equal(await apply(print, out), 0);

  const data = await buildPayload(zip, out);
  assert.equal(data.note, null);
  assert.equal(data.ai?.funniest?.quotes[0].author, PHONE);
  assert.equal(data.ai?.chat.firstAt, FIRST_AT);
  assert.deepEqual(data.shown, { Anabel: 'Anabel', [PHONE]: 'Persona 1', Beto: 'Beto', [GONE]: 'Persona 2' });

  const deck = buildDeck(data, NO_EDITS);
  const page = JSON.stringify(deck) + JSON.stringify(nicknameRows(data).map(row => row.label));
  assert.doesNotMatch(page, /1111|9999|1234|5678/);
  const byId = (id: string) => deck.find(c => c.id === id)!;
  assert.match(JSON.stringify(byId('door').layout), /Persona 2 salió/);
  assert.deepEqual(byId('awards').layout, { type: 'awards', items: [{ name: 'Persona 1', title: 'El risueño' }] });
  assert.deepEqual(byId('names').layout, { type: 'list', items: ['Primos [tachado]'] });
  assert.deepEqual(nicknameRows(data).map(r => r.label), ['Anabel', 'Persona 1', 'Beto', 'Persona 2']);

  const renamed = buildDeck(data, { nicknames: { [PHONE]: 'Primo' }, removed: [] });
  assert.equal(renamed.find(c => c.id === 'verdict')!.line, 'Primo manda.');
  assert.deepEqual(renamed.find(c => c.id === 'awards')!.layout, { type: 'awards', items: [{ name: 'Primo', title: 'El risueño' }] });
});

test('the first message shown is the first one with an author and words', async () => {
  const { zip, out } = await setup();
  const data = await buildPayload(zip, out);
  assert.deepEqual(data.first, { author: PHONE, at: Date.UTC(2026, 0, 13, 10, 1), text: 'jajaja no manches' });
  const only = await setup('[13/01/26, 10:00:00] Ana: ‎imagen omitida\n[13/01/26, 10:01:00] Beto: ‎sticker omitido');
  assert.equal((await buildPayload(only.zip, only.out)).first, null);
});

test('a stamped choice that names someone outside the chat is from another chat', async () => {
  const stamp = { total: 4, firstAt: FIRST_AT };
  const quote = (author: string) => ({ quotes: [{ at: FIRST_AT, author, text: 'x' }], why: 'x' });
  const cases = [
    { funniest: quote('Zoe'), chat: stamp },
    { awards: [{ name: 'Persona 1', title: 'T', why: '' }], chat: stamp },
  ];
  for (const saved of cases) {
    const { zip, out } = await setup();
    await writeFile(join(out, 'ia.json'), JSON.stringify(saved));
    const data = await buildPayload(zip, out);
    assert.equal(data.ai, null);
    assert.match(data.note ?? '', /otro chat/);
  }
  const { zip, out } = await setup();
  await writeFile(join(out, 'ia.json'), JSON.stringify({ funniest: quote(PHONE), chat: stamp }));
  assert.equal((await buildPayload(zip, out)).ai?.funniest?.quotes[0].author, PHONE);
});
