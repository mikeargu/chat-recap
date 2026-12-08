import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AmbiguousDateError, detectOrder, toTimestamp } from '../src/readers/dates.js';
import { splitEntries } from '../src/readers/entries.js';
import { at } from './helpers.js';

test('splits iPhone lines and joins continuations', () => {
  const entries = splitEntries([
    '\uFEFF[31/01/26, 9:05:07\u202Fp.\u00A0m.] Ana: uno',
    'dos',
    '[1/2/26, 00:30:00] Beto: tres',
  ].join('\r\n'));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].rest, 'Ana: uno\ndos');
  assert.deepEqual([entries[0].hour, entries[0].minute, entries[0].second], [21, 5, 7]);
  assert.equal(entries[1].rest, 'Beto: tres');
});

test('splits Android lines', () => {
  const entries = splitEntries('31/1/26, 9:05 p. m. - Ana: uno\n1/2/26, 00:30 - Beto: dos');
  assert.deepEqual(entries.map(e => e.rest), ['Ana: uno', 'Beto: dos']);
});

test('12 a.m. is midnight and 12 p.m. is noon', () => {
  const [a, b] = splitEntries('1/13/26, 12:00 AM - A: x\n1/13/26, 12:00 PM - A: y');
  assert.equal(a.hour, 0);
  assert.equal(b.hour, 12);
});

const order = (...dates: string[]) => detectOrder(splitEntries(dates.map(d => `${d}, 10:00 - A: x`).join('\n')));

test('detects day-month order', () => {
  assert.equal(order('13/01/26'), 'dmy');
  assert.equal(order('01/13/26'), 'mdy');
  assert.equal(order('05/01/26', '04/02/26'), 'dmy');
  assert.throws(() => order('01/02/26', '01/03/26'), AmbiguousDateError);
});

test('builds timestamps, including year-first dates', () => {
  const [a] = splitEntries('05/01/26, 10:00 - A: x');
  assert.equal(toTimestamp(a, 'dmy'), at('2026-01-05 10:00'));
  assert.equal(toTimestamp(a, 'mdy'), at('2026-05-01 10:00'));
  const [b] = splitEntries('2026-03-04, 10:00 - A: x');
  assert.equal(toTimestamp(b, detectOrder([b])), at('2026-03-04 10:00'));
});

const rests = (...lines: string[]) => splitEntries(lines.join('\n')).map(e => e.rest);
const joined = (first: string, ...quoted: string[]) => assert.deepEqual(rests(first, ...quoted), [
  ['Ana: mira', ...quoted].join('\n'),
]);

test('the first header fixes the style of the export', () => {
  joined('13/01/26, 10:00 - Ana: mira', '[13/01/26, 10:00:00] Beto: cita');
  joined('[13/01/26, 10:00:00] Ana: mira', '13/01/26, 10:00 - Beto: cita');
  joined('13/01/26, 10:00 - Ana: mira', '15/03/26 10:00 - Dentista', '20/12/26 21:00 - Posada');
  joined('13/01/26 10:00 - Ana: mira', '15/03/26, 10:00 - con coma');
  joined('13/01/26, 10:00 - Ana: mira', '15.03.26, 10:00 - otro separador', '15/03.26, 10:00 - mezclado');
  joined('13/01/26, 10:00 - Ana: mira', '15/03/2026, 10:00 - cuatro cifras', '2026/03/15, 10:00 - al revés');
  joined('13/01/26, 10:00 - Ana: mira', '[15/03/26, 10:00 - sin cerrar', '15/03/26, 10:00] sin abrir');
});

test('a line with an impossible date or time is message text', () => {
  joined(
    '13/01/26, 10:00 - Ana: mira',
    '45/13/26, 10:00 - x',
    '45/01/26, 10:00 - x',
    '00/01/26, 10:00 - x',
    '13/13/26, 10:00 - x',
    '31/02/26, 10:00 - x',
    '13/01/26, 24:00 - x',
    '13/01/26, 10:60 - x',
  );
  joined('2026-12-31, 10:00 - Ana: mira', '2026-13-01, 10:00 - x', '2026-02-30, 10:00 - x');
  assert.deepEqual(rests('99/99/26 10:00 - basura', '13/01/26, 10:00 - Ana: x'), ['Ana: x']);
});

test('weighs the evidence when the dates point both ways', () => {
  assert.equal(order('13/01/26', '05/02/26', '01/25/26', '06/03/26'), 'dmy');
  assert.equal(order('1/5/26', '1/20/26', '25/12/25', '2/14/26'), 'mdy');
  assert.throws(() => order('01/14/26', '14/01/26', '14/01/26', '01/14/26'), AmbiguousDateError);
});

test('trusts the order most lines agree with, even if quoted lines break the time order', () => {
  assert.equal(order('01/13/25', '12/25/25', '13/01/26', '14/01/26', '15/01/26'), 'dmy');
  assert.equal(order('13/01/25', '25/12/25', '01/13/26', '01/14/26', '01/15/26'), 'mdy');
});

test('trims many blank lines quickly', () => {
  const blank = '\n'.repeat(100_000);
  const start = performance.now();
  const found = rests(`13/01/26, 10:00 - Ana: a${blank}fin${blank}`);
  assert.ok(performance.now() - start < 1000);
  assert.deepEqual(found, [`Ana: a${blank}fin`]);
});

test('keeps non-breaking spaces in the message text', () => {
  assert.deepEqual(
    rests('13/01/26, 9:05\u202Fp.\u00A0m. - Ana: 10\u00A0000', 'otros\u202F5'),
    ['Ana: 10\u00A0000\notros\u202F5'],
  );
});
