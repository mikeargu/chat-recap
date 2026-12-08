import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateEs, duration, monthEs, num, timeEs } from '../src/web/format.js';

test('durations read like a person would say them', () => {
  assert.equal(duration(14_000), '14 s');
  assert.equal(duration(300_000), '5 min');
  assert.equal(duration(4 * 3_600_000 + 20 * 60_000), '4 h 20 min');
  assert.equal(duration(5 * 3_600_000), '5 h');
  assert.equal(duration(528_410_000), '6 días');
  assert.equal(duration(86_400_000), '1 día');
  assert.equal(duration(0), '0 s');
});

test('dates and times use the clock of the export, in Spanish', () => {
  const at = Date.UTC(2026, 8, 25, 16, 5);
  assert.equal(dateEs(at), '25 de septiembre');
  assert.equal(timeEs(at), '16:05');
  assert.equal(monthEs(1), 'enero');
  assert.equal(monthEs(12), 'diciembre');
});

test('numbers get thousands separators', () => {
  assert.equal(num(17_800), '17,800');
  assert.equal(num(58), '58');
});
