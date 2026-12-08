import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LUNA_BLOCK_BYTES, lunaBlocks } from '../src/ai/luna-blocks.js';

const chat = (pauseAt = Infinity) => Array.from({ length: 800 }, (_, id) => ({
  id, at: Date.UTC(2026, 0, 13, 10, 0, id) + (id >= pauseAt ? 60 * 60_000 : 0),
  author: id % 2 ? 'Beto' : 'Anabel', text: id === 4 ? '[tachado]' : '🤯'.repeat(150),
}));

const ids = (text: string) => [...text.matchAll(/^#(\d+) /gm)].map(match => Number(match[1]));

test('Luna caps actual UTF-8 bytes and covers every message with up to seven at the boundary', () => {
  const messages = chat();
  const blocks = lunaBlocks(messages);
  assert.equal(blocks.length, 3);
  for (const { text } of blocks) {
    assert.ok(Buffer.byteLength(text) <= LUNA_BLOCK_BYTES);
    assert.match(text, /^@13\/01\n/);
  }
  const [first, second, third] = blocks.map(block => ids(block.text));
  assert.deepEqual(second.slice(0, 7), first.slice(-7));
  assert.deepEqual(third.slice(0, 7), second.slice(-7));
  assert.deepEqual([...first, ...second.slice(7), ...third.slice(7)], messages.map(message => message.id));
  assert.equal(blocks[0].allowed.has(4), false);
});

test('Luna cuts at a natural pause near the cap and starts the next block without repetition', () => {
  const blocks = lunaBlocks(chat(305));
  assert.equal(ids(blocks[0].text).at(-1), 304);
  assert.equal(ids(blocks[1].text)[0], 305);
});
