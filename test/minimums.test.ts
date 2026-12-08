import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildRecap } from '../src/stats/recap.js';
import type { Message } from '../src/types.js';
import { cutYear } from '../src/year.js';
import { msg } from './helpers.js';

const two = (n: number): string => String(n).padStart(2, '0');

type Line = readonly [when: string, author: string];

const recapOf = (lines: readonly Line[]) =>
  buildRecap(cutYear(lines.map(([when, author], id): Message => msg(id, when, author))));

/** Three people make it a group; Caro's only message sits months away from the rest. */
const groupOf = (lines: readonly Line[]) => recapOf([...lines, ['2026-09-01 12:00', 'Caro']]).group!;

test('the interest meter needs 100 messages', () => {
  const chat = (total: number) =>
    recapOf(Array.from({ length: total }, (_, i): Line =>
      [`2026-06-01 ${two(10 + Math.floor(i / 60))}:${two(i % 60)}`, i % 2 ? 'Beto' : 'Ana']));
  assert.equal(chat(99).meter, null);
  assert.equal(chat(100).meter?.length, 2);
});

test('the suspicious duo needs 10 exchanges', () => {
  const duo = (exchanges: number) =>
    groupOf(Array.from({ length: exchanges + 1 }, (_, i): Line =>
      [`2026-06-01 10:${two(i)}`, i % 2 ? 'Beto' : 'Ana'])).duo;
  assert.equal(duo(9), null);
  assert.deepEqual(duo(10), { people: ['Ana', 'Beto'], times: 10 });
});

test('the owl needs 10 night messages', () => {
  const owl = (nights: number) =>
    groupOf([
      ...Array.from({ length: nights }, (_, i): Line => [`2026-06-01 01:${two(i)}`, 'Ana']),
      ['2026-06-01 02:00', 'Beto'],
    ]).owl;
  assert.equal(owl(9), null);
  assert.equal(owl(10), 'Ana');
});

/** Ana starts one conversation a day; Beto answers a minute later on the answered days. */
const anaStarts = (days: number, unanswered: number): Line[] =>
  Array.from({ length: days }, (_, i): Line[] => {
    const date = `2026-06-${two(i + 1)}`;
    const start: Line = [`${date} 10:00`, 'Ana'];
    return i < unanswered ? [start] : [start, [`${date} 10:01`, 'Beto']];
  }).flat();

test('the reviver needs 3 conversations started', () => {
  assert.equal(groupOf(anaStarts(2, 0)).reviver, null);
  assert.equal(groupOf(anaStarts(3, 0)).reviver, 'Ana');
});

test('the ignored one needs 2 unanswered starts', () => {
  assert.equal(groupOf(anaStarts(3, 1)).ignored, null);
  assert.equal(groupOf(anaStarts(3, 2)).ignored, 'Ana');
});

test('the chat killer needs 3 silences', () => {
  // Ana writes 20 messages; each of the first "silences" of them is followed by a day of nothing.
  const killer = (silences: number) => {
    const quiet = Array.from({ length: silences }, (_, i): Line => [`2026-06-${two(i + 1)} 10:00`, 'Ana']);
    const talk = Array.from({ length: 20 - silences }, (_, i): Line =>
      [`2026-06-20 10:${two(i)}`, 'Ana']);
    // Beto writes last, so nothing of Ana's is left before the long wait for Caro.
    return groupOf([...quiet, ...talk, ['2026-06-20 11:00', 'Beto']]).killer;
  };
  assert.equal(killer(2), null);
  assert.equal(killer(3), 'Ana');
});

test('no one is the loudest or the quietest when two share the place', () => {
  const counts = (...authors: string[]) => {
    const { loudest, quietest } = recapOf(authors.map((author, i): Line => [`2026-06-01 10:${two(i)}`, author])).group!;
    return [loudest, quietest];
  };
  assert.deepEqual(counts('Ana', 'Ana', 'Beto', 'Beto', 'Caro'), [null, 'Caro']);
  assert.deepEqual(counts('Ana', 'Ana', 'Beto', 'Caro'), ['Ana', null]);
});

test('a shared reviver or ignored award is not given', () => {
  const days = ['Ana', 'Ana', 'Ana', 'Beto', 'Beto', 'Beto'];
  const group = groupOf(days.map((author, i): Line => [`2026-06-${two(i + 1)} 10:00`, author]));
  assert.deepEqual([group.reviver, group.ignored], [null, null]);
});

test('a shared owl award is not given', () => {
  const nights = Array.from({ length: 20 }, (_, i): Line => [`2026-06-01 01:${two(i)}`, i < 10 ? 'Ana' : 'Beto']);
  assert.equal(groupOf(nights).owl, null);
});

test('a shared chat killer award is not given', () => {
  // Each of them: 3 messages followed by a day of nothing, then 17 more. Dani writes last.
  const quiet = ['Ana', 'Ana', 'Ana', 'Beto', 'Beto', 'Beto']
    .map((author, i): Line => [`2026-06-${two(i + 1)} 10:00`, author]);
  const talk = Array.from({ length: 34 }, (_, i): Line => [`2026-06-20 10:${two(i)}`, i < 17 ? 'Ana' : 'Beto']);
  assert.equal(groupOf([...quiet, ...talk, ['2026-06-20 11:00', 'Dani']]).killer, null);
});

/** Two people taking turns, "minutes" apart. */
const turns = (date: string, a: string, b: string, minutes: number): Line[] =>
  Array.from({ length: 11 }, (_, i): Line => [`${date} 10:${two(i * minutes)}`, i % 2 ? b : a]);

test('a shared suspicious duo is not given', () => {
  const lines = [...turns('2026-06-01', 'Ana', 'Beto', 1), ...turns('2026-06-02', 'Caro', 'Dani', 1)];
  assert.equal(groupOf(lines).duo, null);
});

test('the duo window is strictly under 5 minutes', () => {
  assert.equal(groupOf(turns('2026-06-01', 'Ana', 'Beto', 5)).duo, null);
  assert.equal(groupOf(turns('2026-06-01', 'Ana', 'Beto', 4)).duo?.times, 10);
});
