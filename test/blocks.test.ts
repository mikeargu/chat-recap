import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocksOf, line, shownNames, toSafe } from '../src/ai/blocks.js';
import { cutYear } from '../src/year.js';
import { msg } from './helpers.js';

const chat = (count: number, text = 'hola') =>
  cutYear(Array.from({ length: count }, (_, i) => msg(i, '2026-10-05 09:07', i % 2 ? 'Beto' : 'Ana', text)));

test('writes one safe line per message', () => {
  const { messages, aliases } = toSafe(cutYear([
    msg(0, '2026-10-05 09:07', 'Ana', 'uno\ndos 33 1234 5678'),
    msg(1, '2026-10-05 09:08', '+52 1 33 1111 2222', '', 'audio'),
    msg(2, '2026-10-05 09:09', 'Ana', 'a'.repeat(600)),
  ]));
  assert.equal(line(messages[0]), '#0 05/10 09:07 Ana: uno / dos [tachado]');
  assert.equal(line(messages[1]), '#1 05/10 09:08 Persona 1: [audio]');
  assert.deepEqual(aliases, { 'Persona 1': '+52 1 33 1111 2222' });
  assert.equal(messages[2].text.length, 501);
});

test('keeps every message inside the block and part limits', () => {
  const blocks = blocksOf(toSafe(chat(9_000)).messages);
  assert.equal(blocks.length, 6);
  assert.equal(blocks[0].length, 2);
  const lines = blocks.flat().flatMap(part => part.split('\n'));
  assert.equal(lines.length, 9_000);
});

test('cuts by size when messages are long', () => {
  const blocks = blocksOf(toSafe(chat(500, 'x '.repeat(300))).messages);
  assert.ok(blocks.length >= 2);
  for (const block of blocks) {
    assert.ok(block.join('\n').length <= 75_000);
    for (const part of block) assert.ok(part.length <= 50_000);
  }
});

test('people who never wrote get names after, leaving the ones the AI saw as they were', () => {
  const people = ['Ana', '+52 33 1111 2222'];
  const all = shownNames(people, ['Persona 1', '+52 33 9999 8888', 'Ana']);
  assert.deepEqual([...shownNames(people)], [['Ana', 'Ana'], ['+52 33 1111 2222', 'Persona 1']]);
  assert.deepEqual([...all], [
    ['Ana', 'Ana'], ['+52 33 1111 2222', 'Persona 1'], ['Persona 1', 'Persona 2'], ['+52 33 9999 8888', 'Persona 3'],
  ]);
});
