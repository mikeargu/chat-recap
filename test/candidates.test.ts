import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toSafe } from '../src/ai/blocks.js';
import { finalists, finalistsText, parseCandidates } from '../src/ai/candidates.js';
import { shortText } from '../src/ai/json.js';
import { cutYear } from '../src/year.js';
import { msg } from './helpers.js';

const { messages } = toSafe(cutYear(Array.from({ length: 100 }, (_, i) =>
  msg(i, '2026-10-05 09:00', i % 2 ? 'Beto' : 'Ana', `m${i}`))));
const ids = new Set(messages.map(m => m.id));

test('keeps only well formed candidates', () => {
  const reply = '```json\n' + JSON.stringify({ candidates: [
    { type: 'funny', ids: [3, 4], why: 'x'.repeat(300), score: 99 },
    { type: 'funny', ids: [999], why: 'no existe', score: 5 },
    { type: 'otra', ids: [1], why: 'tipo', score: 5 },
    { type: 'drama', ids: ['1', 2.5, 7], why: 'llama al 33 1234 5678' },
    null,
  ] }) + '\n```';
  const found = parseCandidates(reply, ids)!;
  assert.deepEqual(found.map(c => [c.type, c.ids, c.score]), [['funny', [3, 4], 10], ['drama', [7], 5]]);
  assert.equal(found[0].why.length, 120);
  assert.equal(found[1].why, 'llama al [tachado]');
  assert.equal(parseCandidates('no es json', ids), null);
  assert.deepEqual(parseCandidates('{"candidates":[]}', ids), []);
});

test('keeps an AI string on one line and never cuts a character in half', () => {
  for (const separator of ['\n', '\r\n', '\u0085', '\u001c', '\u001e', ' ', '\u0000']) {
    assert.equal(shortText(`uno${separator}#1 Ana: dos`, 120), 'uno #1 Ana: dos', JSON.stringify(separator));
  }
  assert.equal(shortText('ana     @     gmail.com', 120), '[tachado]');
  assert.equal(shortText('abc\u{1F600}', 4), 'abc');
  assert.equal(shortText(7, 120), '');
});

test('tells an unreadable reply from one with no candidates', () => {
  assert.equal(parseCandidates('{"candidates":[{"type":"funny","ids":[1]},', ids), null);
  assert.equal(parseCandidates('{"candidates":"x"}', ids), null);
  assert.equal(parseCandidates('', ids), null);
  assert.deepEqual(parseCandidates('{"candidates":[{"type":"funny","ids":[999]}]}', ids), []);
});

test('finds the last well formed candidates object among other text with braces', () => {
  const good = (id: number) => `{"candidates":[{"type":"funny","ids":[${id}],"why":"a } b","score":7}]}`;
  const reply = `Voy {a ver}. ${good(1)} luego corrijo: ${good(2)} {fin}`;
  assert.deepEqual(parseCandidates(reply, ids)?.map(c => c.ids), [[2]]);
  assert.deepEqual(parseCandidates(`${good(3)} y {"candidates": [roto`, ids)?.map(c => c.ids), [[3]]);
  assert.deepEqual(parseCandidates(`{"nota":"x"} ${good(4)}`, ids)?.map(c => c.ids), [[4]]);
});

test('keeps at most 8 per type from one reply, best first, without repeats', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ type: 'funny', ids: [i + 1], score: i + 1 }));
  const repeated = [{ type: 'funny', ids: [50, 51], score: 10 }, { type: 'funny', ids: [51, 50], score: 10 }];
  const found = parseCandidates(JSON.stringify({ candidates: [...many, ...repeated] }), ids)!;
  assert.equal(found.length, 8);
  assert.deepEqual(found.map(c => c.score), [10, 10, 10, 10, 9, 8, 7, 6]);
  assert.equal(found.filter(c => c.ids.includes(50)).length, 1);
});

test('keeps the six best of each type and drops repeated moments', () => {
  const many = Array.from({ length: 15 }, (_, i) => ({ type: 'funny' as const, ids: [i], why: '', score: (i % 10) + 1 }));
  const best = finalists([...many, { type: 'funny', ids: [14], why: 'otra vez', score: 9 }, { type: 'deep', ids: [14], why: '', score: 1 }]);
  assert.equal(best.filter(c => c.type === 'funny').length, 6);
  assert.equal(best.filter(c => c.ids.join() === '14' && c.type === 'funny').length, 1);
  assert.equal(best[0].score, 10);
  assert.equal(best.filter(c => c.type === 'deep').length, 1);
});

test('shows each finalist with a little context and tells the shown ids per section', () => {
  const { text, sections } = finalistsText([{ type: 'funny', ids: [10, 12], why: 'risa', score: 9 }], messages);
  assert.match(text, /## funny \(9\): risa/);
  assert.match(text, /#8 .*m8/);
  assert.deepEqual(sections, [[8, 9, 10, 11, 12, 13, 14]]);
});

test('a section shows at most 20 lines and drops what falls outside them', () => {
  const { text, sections } = finalistsText([{ type: 'deep', ids: [0, 99], why: '', score: 1 }], messages);
  assert.equal(sections[0].length, 20);
  assert.ok(!sections[0].includes(99));
  assert.equal(text.split('\n').length, 21);
});
