import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { nameOf, nicknameRows } from '../src/web/model.js';
import { payload, recap } from './fixtures-web.js';
import { start, step } from '../src/web/player.js';

const html = await readFile(new URL('../../src/web/index.html', import.meta.url), 'utf8');

test('the page has what app.ts needs and nothing from outside', () => {
  for (const id of ['progress', 'card', 'back', 'play', 'next', 'download', 'remove', 'status', 'nicknames']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(html, /<canvas id="card" width="1080" height="1920"/);
  assert.match(html, /<script type="module" src="web\/app\.js"><\/script>/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /<script(?![^>]*src=)/);
});

test('every script the page loads finds its imports among the files the server sends', async () => {
  // The server sends only dist/src/web/*.js, as plain modules with no bundler.
  const folder = new URL('../src/web/', import.meta.url);
  const names = (await readdir(folder)).filter(name => name.endsWith('.js'));
  assert.ok(names.includes('app.js'));
  for (const name of names) {
    const code = await readFile(new URL(name, folder), 'utf8');
    const specifiers = [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)].map(m => m[1]);
    for (const specifier of specifiers) {
      assert.match(specifier, /^\.\/[\w-]+\.js$/, `${name} imports ${specifier}`);
      assert.ok(names.includes(specifier.slice(2)), `${name} imports ${specifier}`);
    }
  }
});

test('the player can go straight to a card, within the deck', () => {
  assert.equal(step(start(false), { type: 'goto', index: 2 }, 4).index, 2);
  assert.equal(step(start(false), { type: 'goto', index: 9 }, 4).index, 3);
  assert.equal(step(start(false), { type: 'goto', index: -1 }, 4).index, 0);
});

const NONE = { nicknames: {}, shown: {} };

test('a name that every object knows is still just a name', () => {
  assert.equal(nameOf(NONE, 'constructor'), 'constructor');
  assert.equal(nameOf({ ...NONE, nicknames: { Ana: '  ' } }, 'Ana'), 'Ana');
  assert.equal(nameOf({ ...NONE, nicknames: { Ana: ' Anita ' } }, 'Ana'), 'Anita');
});

test('without a nickname a person goes by the name that is safe to show', () => {
  const names = { nicknames: { '+52 33 1111 2222': ' ' }, shown: { '+52 33 1111 2222': 'Persona 1' } };
  assert.equal(nameOf(names, '+52 33 1111 2222'), 'Persona 1');
  assert.equal(nameOf({ ...names, nicknames: { '+52 33 1111 2222': 'Primo' } }, '+52 33 1111 2222'), 'Primo');
});

test('there is a nickname row for everyone a card can name, never under a phone number', () => {
  const group = {
    loudest: null, quietest: null, killer: null, reviver: null, ignored: null, owl: null, duo: null, names: [],
    door: [{ type: 'leave' as const, who: '+52 33 9999 8888', at: 0 }, { type: 'leave' as const, who: 'Tú', at: 0 }],
  };
  const data = payload({
    recap: recap({ isGroup: true, group }),
    shown: { Ana: 'Ana', Beto: 'Persona 1', '+52 33 9999 8888': 'Persona 2' },
  });
  assert.deepEqual(nicknameRows(data), [
    { real: 'Ana', label: 'Ana' }, { real: 'Beto', label: 'Persona 1' }, { real: '+52 33 9999 8888', label: 'Persona 2' },
  ]);
});
