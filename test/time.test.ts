import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversations, deepNights, longestSilence, replyTimes, streak } from '../src/stats/time.js';
import { at, msg } from './helpers.js';

const chat = [
  msg(0, '2026-03-01 10:00', 'Ana'),
  msg(1, '2026-03-01 10:05', 'Beto'),
  msg(2, '2026-03-02 10:00', 'Ana'),
  msg(3, '2026-03-03 09:00', 'Beto'),
  msg(4, '2026-03-10 09:00', 'Ana'),
];

test('streak, silence and conversations', () => {
  assert.deepEqual(streak(chat), { days: 3, from: at('2026-03-01 00:00'), to: at('2026-03-03 00:00') });
  assert.deepEqual(longestSilence(chat), {
    ms: 7 * 86_400_000, from: at('2026-03-03 09:00'), to: at('2026-03-10 09:00'), brokenBy: 'Ana',
  });
  assert.deepEqual(conversations(chat).map(c => c.length), [2, 1, 1, 1]);
});

test('typical reply stays inside a conversation; record does not', () => {
  const times = replyTimes(chat);
  assert.deepEqual(times.get('Beto'), { typical: 300_000, record: 23 * 3_600_000 });
  assert.deepEqual(times.get('Ana'), { typical: null, record: 7 * 86_400_000 });
});

test('a reply is timed from the first unanswered message', () => {
  const times = replyTimes([
    msg(0, '2026-03-01 10:00', 'Beto'),
    msg(1, '2026-03-11 10:00', 'Beto'),
    msg(2, '2026-03-11 10:01', 'Ana'),
    msg(3, '2026-03-11 10:03', 'Ana'),
    msg(4, '2026-03-11 10:04', 'Beto'),
  ]);
  assert.deepEqual(times.get('Ana'), { typical: null, record: 10 * 86_400_000 + 60_000 });
  assert.deepEqual(times.get('Beto'), { typical: 180_000, record: 180_000 });
});

test('the 6 hour limit applies to the whole wait', () => {
  const times = replyTimes([
    msg(0, '2026-03-01 10:00', 'Ana'),
    msg(1, '2026-03-01 15:00', 'Ana'),
    msg(2, '2026-03-01 16:00', 'Beto'),
  ]);
  assert.deepEqual(times.get('Beto'), { typical: null, record: 6 * 3_600_000 });
});

test('a deep night needs 20 messages from two people', () => {
  const night = (count: number, solo = false) =>
    Array.from({ length: count }, (_, i) =>
      msg(i, `2026-04-01 00:${String(i).padStart(2, '0')}`, !solo && i % 2 ? 'Beto' : 'Ana'));
  assert.equal(deepNights(night(20)), 1);
  assert.equal(deepNights(night(19)), 0);
  assert.equal(deepNights(night(20, true)), 0);
});
