import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDeck } from '../src/web/cards.js';
import { NO_EDITS } from '../src/web/model.js';
import { payload, person, recap } from './fixtures-web.js';

const group = {
  loudest: 'Beto', quietest: 'Caro', killer: 'Caro', reviver: 'Ana', ignored: 'Beto', owl: null,
  duo: { people: ['Ana', 'Beto'] as [string, string], times: 21 },
  door: [{ type: 'leave' as const, who: 'Dani', at: Date.UTC(2026, 5, 2) }, { type: 'join' as const, who: 'Dani', at: Date.UTC(2026, 6, 9) }],
  names: ['Los de siempre', 'Los de nunca'],
};
const groupPayload = () => payload({
  recap: recap({
    isGroup: true, meter: null, group,
    people: [person('Beto', { messages: 300 }), person('Ana'), person('Caro', { messages: 20 })],
  }),
  ai: { ...payload().ai!, awards: [{ name: 'Ana', title: 'La jefa', why: 'manda' }, { name: 'Caro', title: 'La espía', why: '' }] },
});

test('a group deck has the group cards and no meter', () => {
  const deck = buildDeck(groupPayload(), NO_EDITS);
  assert.deepEqual(deck.map(c => c.id), [
    'year', 'first', 'streak', 'loudest', 'killer', 'reviver', 'ignored', 'duo', 'nights', 'deep',
    'vocabulary', 'affection', 'plans', 'gossip', 'regret', 'door', 'names', 'funniest', 'drama', 'awards', 'verdict',
  ]);
});

test('group cards show the right people', () => {
  const deck = buildDeck(groupPayload(), { nicknames: { Caro: 'Carito' }, removed: [] });
  const byId = (id: string) => deck.find(c => c.id === id)!;
  assert.deepEqual(byId('loudest').layout, { type: 'bars', unit: 'mensajes', items: [['Beto', 300], ['Ana', 100], ['Carito', 20]] });
  assert.deepEqual(byId('killer').layout, { type: 'title', title: ['Carito'] });
  assert.deepEqual(byId('duo').layout, { type: 'title', title: ['Ana', 'y', 'Beto'] });
  assert.match(byId('duo').line, /21/);
  assert.deepEqual(byId('names').layout, { type: 'list', items: ['Los de siempre', 'Los de nunca'] });
  assert.deepEqual(byId('awards').layout, { type: 'awards', items: [
    { name: 'Ana', title: 'La jefa' }, { name: 'Carito', title: 'La espía' },
  ] });
  assert.equal(byId('door').layout.type, 'list');
  assert.match(JSON.stringify(byId('door').layout), /Dani salió/);
});

test('awards without the model are simply absent', () => {
  const none = groupPayload();
  const deck = buildDeck({ ...none, ai: { ...none.ai!, awards: undefined } }, NO_EDITS);
  assert.ok(!deck.some(c => c.id === 'awards'));
  assert.ok(!deck.some(c => c.id === 'owl'));
});

test('vocabulary adds up everyone in a group', () => {
  const vocabulary = buildDeck(groupPayload(), NO_EDITS).find(c => c.id === 'vocabulary')!.layout;
  assert.equal(vocabulary.type === 'grid' && vocabulary.items[0][0], 90);
});

test('the quietest is named under the loudest, and lists stop at six', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => `Nombre ${i}`);
  const door = many(8).map((who, i) => ({ type: 'remove' as const, who, at: Date.UTC(2026, 0, i + 1) }));
  const people = many(7).map((name, i) => person(name, { messages: 70 - i }));
  const data = payload({
    recap: recap({ isGroup: true, meter: null, people, group: { ...group, quietest: 'Nombre 6', owl: 'Nombre 0', door, names: many(9) } }),
  });
  const deck = buildDeck(data, { nicknames: { 'Nombre 6': 'Seis', 'Nombre 1': 'Uno' }, removed: [] });
  const byId = (id: string) => deck.find(c => c.id === id)!;
  assert.equal(byId('loudest').line, 'Seis observa en silencio.');
  const loudest = byId('loudest').layout;
  assert.equal(loudest.type === 'bars' && loudest.items.length, 5);
  const doorList = byId('door').layout;
  assert.deepEqual(doorList.type === 'list' && doorList.items.slice(0, 2), ['A Nombre 0 lo sacaron', 'A Uno lo sacaron']);
  assert.equal(doorList.type === 'list' && doorList.items.length, 6);
  const names = byId('names').layout;
  assert.equal(names.type === 'list' && names.items.length, 6);
  assert.deepEqual(byId('owl').layout, { type: 'title', title: ['Nombre 0'] });
});

test('the owner of the export reads naturally on the door card', () => {
  const door = (['leave', 'join', 'remove'] as const).map(type => ({ type, who: 'Tú', at: 0 }));
  const data = payload({ recap: recap({ isGroup: true, meter: null, group: { ...group, door } }) });
  const list = buildDeck(data, NO_EDITS).find(c => c.id === 'door')!.layout;
  assert.deepEqual(list.type === 'list' && list.items, ['Saliste', 'Entraste', 'Te sacaron']);
});

test('door entries use the shown name of people who never wrote', () => {
  const door = [{ type: 'leave' as const, who: '+52 33 9999 8888', at: 0 }];
  const data = payload({
    recap: recap({ isGroup: true, meter: null, group: { ...group, door } }),
    shown: { '+52 33 9999 8888': 'Persona 2' },
  });
  const list = buildDeck(data, NO_EDITS).find(c => c.id === 'door')!.layout;
  assert.deepEqual(list.type === 'list' && list.items, ['Persona 2 salió']);
});
