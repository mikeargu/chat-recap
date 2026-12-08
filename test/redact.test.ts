import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redact } from '../src/ai/redact.js';

test('crosses out personal data and secrets', () => {
  const cases: [string, string][] = [
    ['escríbeme a ana.b@example.com ya', 'escríbeme a [tachado] ya'],
    ['mira https://x.com/a?b=1 y www.sitio.mx', 'mira [tachado] y [tachado]'],
    ['mi cel +52 33 1234 5678.', 'mi cel [tachado].'],
    ['tarjeta 4111 1111 1111 1111', 'tarjeta [tachado]'],
    ['la contraseña es perrito, no la pierdas', 'la contraseña [tachado]'],
    ['el código 483920 llegó', 'el código [tachado]'],
    ['CURP XXXX000000XXXXXX00', 'CURP [tachado]'],
    ['llave sk-abcdefgh12345678', 'llave [tachado]'],
  ];
  for (const [text, expected] of cases) assert.equal(redact(text), expected, text);
});

test('leaves ordinary talk alone', () => {
  for (const text of [
    'son las 10:30 y fueron 1500 pesos',
    'jajajajajajajajajajajaja',
    'nos vemos el 12/10',
    'el código de vestimenta es formal',
  ]) assert.equal(redact(text), text);
});

test('stays fast on long hostile text', () => {
  const started = Date.now();
  for (const text of ['a'.repeat(60_000), '1 '.repeat(30_000), 'a.'.repeat(30_000), 'clave '.repeat(10_000)]) redact(text);
  assert.ok(Date.now() - started < 2_000);
});
