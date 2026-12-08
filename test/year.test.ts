import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ChatError } from '../src/types.js';
import { cutYear } from '../src/year.js';
import { msg } from './helpers.js';

test('keeps only 2026 and detects who is in the chat', () => {
  const chat = cutYear([
    msg(0, '2025-12-31 23:59', 'Vieja'),
    msg(1, '2026-01-01 00:00', 'Ana'),
    msg(2, '2026-12-31 23:59', 'Beto'),
    msg(3, '2026-06-01 10:00', 'Ana'),
    msg(4, '2027-01-01 00:00', 'Futuro'),
  ]);
  assert.deepEqual(chat.messages.map(m => m.id), [1, 3, 2]);
  assert.deepEqual(chat.people, ['Ana', 'Beto']);
  assert.equal(chat.isGroup, false);
  assert.equal(chat.mayBeTruncated, false);
});

test('messages with the same time keep the order of the file', () => {
  const chat = cutYear([
    msg(0, '2026-05-02 10:00', 'Ana'),
    msg(1, '2026-05-01 10:00', 'Beto'),
    msg(2, '2026-05-01 10:00', 'Ana'),
    msg(3, '2026-05-01 10:00', 'Beto'),
  ]);
  assert.deepEqual(chat.messages.map(m => m.id), [1, 2, 3, 0]);
});

test('three people make a group', () => {
  const chat = cutYear(['Ana', 'Beto', 'Caro'].map((n, i) => msg(i, '2026-02-01 10:00', n)));
  assert.equal(chat.isGroup, true);
});

test('warns when a capped export starts inside the year', () => {
  const many = Array.from({ length: 10_000 }, (_, i) => msg(i, '2026-03-01 10:00', i % 2 ? 'Ana' : 'Beto'));
  assert.equal(cutYear(many).mayBeTruncated, true);
});

test('the warning looks at the whole exported file, not only at the year', () => {
  const file = (first: string, rest: string) =>
    Array.from({ length: 10_000 }, (_, i) => msg(i, i < 2 ? first : rest, i % 2 ? 'Ana' : 'Beto'));
  assert.equal(cutYear(file('2025-12-31 10:00', '2026-03-01 10:00')).mayBeTruncated, false);
  assert.equal(cutYear(file('2026-03-01 10:00', '2027-03-01 10:00')).mayBeTruncated, true);
});

const exported = (total: number, when = '2026-03-01 10:00') =>
  Array.from({ length: total }, (_, i) => msg(i, when, i % 2 ? 'Ana' : 'Beto'));

test('warns only when the total is near one of the two caps', () => {
  const warns = (total: number) => cutYear(exported(total)).mayBeTruncated;
  assert.deepEqual([9_499, 9_500, 10_500, 10_501].map(warns), [false, true, true, false]);
  assert.deepEqual([37_999, 38_000, 42_000, 42_001].map(warns), [false, true, true, false]);
});

test('an old notice on top does not hide the warning', () => {
  const notice = (when: string) => ({ ...msg(0, when, 'x', when, 'system'), author: null });
  assert.equal(cutYear([notice('2020-01-01 10:00'), ...exported(10_000)]).mayBeTruncated, true);
  const whole = [msg(0, '2025-12-31 10:00', 'Ana'), ...exported(10_000)];
  assert.equal(cutYear([notice('2026-03-01 10:00'), ...whole]).mayBeTruncated, false);
});

test('a file with nothing before January 1 may be cut; one that reaches back is whole', () => {
  assert.equal(cutYear(exported(10_000, '2026-01-01 00:00')).mayBeTruncated, true);
  const reachesBack = [msg(0, '2025-12-31 23:59', 'Ana'), ...exported(10_000, '2026-01-01 00:00')];
  assert.equal(cutYear(reachesBack).mayBeTruncated, false);
});

test('refuses an empty year or a single writer', () => {
  assert.throws(() => cutYear([msg(0, '2025-01-01 10:00', 'Ana')]), ChatError);
  assert.throws(() => cutYear([msg(0, '2026-01-01 10:00', 'Ana')]), ChatError);
});
