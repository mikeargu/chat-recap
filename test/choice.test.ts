import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toSafe } from '../src/ai/blocks.js';
import { parseChoice, readChoice } from '../src/ai/choice.js';
import { ChatError } from '../src/types.js';
import { cutYear } from '../src/year.js';
import { at, msg } from './helpers.js';

const { messages } = toSafe(cutYear([
  msg(0, '2026-10-05 09:00', 'Ana', 'uno'),
  msg(1, '2026-10-05 09:01', 'Beto', 'dos'),
  msg(2, '2026-10-05 09:02', 'Caro', 'tres'),
]));
const context = { messages, sections: [[0, 1]], people: ['Ana', 'Beto', 'Caro'], isGroup: true };

test('copies quotes from the chat, never from the reply', () => {
  const choice = parseChoice(JSON.stringify({
    funniest: { ids: [1, 0, 2], why: 'se rieron', quotes: ['inventado'] },
    verdict: { title: 'T'.repeat(99), text: 'amistad' },
    awards: [
      { name: 'Ana', title: 'La jefa', why: 'manda' },
      { name: 'Ana', title: 'Otra', why: '' },
      { name: 'Nadie', title: 'No', why: '' },
    ],
  }), context);
  assert.deepEqual(choice.funniest?.quotes, [
    { at: at('2026-10-05 09:00'), author: 'Ana', text: 'uno' },
    { at: at('2026-10-05 09:01'), author: 'Beto', text: 'dos' },
  ]);
  assert.equal(choice.deep, undefined);
  assert.equal(choice.verdict?.title.length, 40);
  assert.deepEqual(choice.awards?.map(a => a.name), ['Ana']);
});

test('gives awards only to groups and refuses an empty answer', () => {
  const alone = parseChoice('{"awards":[{"name":"Ana","title":"x"}],"verdict":{"title":"a","text":"b"}}', { ...context, isGroup: false });
  assert.equal(alone.awards, undefined);
  assert.throws(() => parseChoice('{}', context), ChatError);
  assert.throws(() => parseChoice('nada', context), ChatError);
});

test('the drama month is the month of its first quote, not what the reply says', () => {
  const choice = parseChoice('{"drama":{"month":3,"ids":[1,0],"why":"x"}}', context);
  assert.equal(choice.drama?.month, 10);
  assert.equal(parseChoice('{"drama":{"month":"x","ids":[0],"why":"x"}}', context).drama?.month, 10);
});

test('a moment keeps ids from one section only', () => {
  const sections = [[0, 1], [1, 2], [2]];
  const pick = (ids: number[]) =>
    parseChoice(JSON.stringify({ funniest: { ids, why: '' } }), { ...context, sections })
      .funniest?.quotes.map(q => q.text);
  assert.deepEqual(pick([0, 1]), ['uno', 'dos']);
  assert.deepEqual(pick([2, 1]), ['dos', 'tres']);
  assert.deepEqual(pick([1, 2, 0]), ['uno', 'dos']);
  assert.deepEqual(pick([0, 2]), ['uno']);
  assert.deepEqual(pick([99, 2, 0]), ['tres']);
  assert.throws(() => pick([99]), ChatError);
});

test('a verdict or award whose title is only invisible characters is empty', () => {
  const choice = parseChoice(JSON.stringify({
    funniest: { ids: [0], why: '' },
    verdict: { title: '\u200D\u3164', text: 'amistad' },
    awards: [{ name: 'Ana', title: '\u200D\uFE0F', why: 'x' }],
  }), context);
  assert.equal(choice.verdict, undefined);
  assert.equal(choice.awards, undefined);
});

test('says what the reply asked for that was left out, without quoting anything', () => {
  const nine = { ids: [0, 1, 2, 3, 4, 5, 6, 7, 8], why: '' };
  const many = Array.from({ length: 9 }, (_, i) => msg(i, '2026-10-05 09:00', 'Ana', `m${i}`));
  const wide = { messages: toSafe(cutYear(many.concat(msg(9, '2026-10-05 09:01', 'Beto')))).messages };
  const read = (reply: unknown, extra = {}) => readChoice(JSON.stringify(reply), {
    ...context, ...wide, sections: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], ...extra,
  });
  assert.deepEqual(read({ funniest: nine }).unused, ['lo chistoso (números de sobra: 1)']);
  assert.deepEqual(read({ funniest: 'texto del chat', deep: { ids: [0], why: '' } }).unused,
    ['lo chistoso (sin citas válidas)']);
  assert.deepEqual(read({ awards: 'todos', deep: { ids: [0], why: '' } }).unused, ['los premios (no es una lista)']);
  assert.deepEqual(read({ awards: [{ name: 'Ana', title: 'x' }], deep: { ids: [0], why: '' } }, { isGroup: false }).unused,
    ['los premios (solo hay premios en grupos)']);
  assert.deepEqual(read({ drama: { ids: [0], month: 10 } }).unused, []);
  assert.deepEqual(read({ deep: { ids: [0], why: '' } }).unused, []);
});
