import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDeck } from '../src/web/cards.js';
import { NO_EDITS } from '../src/web/model.js';
import { moment, payload, person, recap } from './fixtures-web.js';

const ids = (deck: { id: string }[]) => deck.map(c => c.id);

test('a two-person deck follows the design order', () => {
  assert.deepEqual(ids(buildDeck(payload(), NO_EDITS)), [
    'year', 'first', 'streak', 'silence', 'starts', 'replies', 'length', 'nights', 'deep', 'vocabulary',
    'affection', 'plans', 'gossip', 'regret', 'funniest', 'drama', 'meter', 'verdict',
  ]);
});

test('cards that show quotes start hidden', () => {
  const hidden = buildDeck(payload(), NO_EDITS).filter(c => c.isPrivate).map(c => c.id);
  assert.deepEqual(hidden, ['first', 'deep', 'funniest', 'drama']);
});

test('numbers and names land on the right cards', () => {
  const deck = buildDeck(payload(), NO_EDITS);
  const byId = (id: string) => deck.find(c => c.id === id)!;
  assert.deepEqual(byId('streak').layout, { type: 'stat', value: 32, suffix: '', unit: 'días seguidos' });
  assert.deepEqual(byId('starts').layout, { type: 'bars', unit: 'pláticas empezadas', items: [['Ana', 35], ['Beto', 27]] });
  assert.deepEqual(byId('meter').layout, { type: 'bars', unit: '% de interés', items: [['Ana', 65], ['Beto', 35]] });
  assert.equal(byId('silence').layout.type, 'stat');
  assert.match(byId('silence').line, /Beto/);
  assert.match(byId('starts').line, /Ana/);
  assert.equal(byId('drama').kicker, 'El drama de noviembre');
  const first = byId('first').layout;
  assert.equal(first.type === 'quotes' && first.quotes[0].text, 'hola, soy yo');
  assert.equal(byId('verdict').line, 'Se quieren y no lo dicen.');
});

test('cards without data are left out', () => {
  const bare = buildDeck(payload({
    ai: null, first: null,
    recap: recap({
      meter: null, deepNights: 0, silence: null,
      people: [person('Ana', { plans: 0, gossip: 0, deleted: 0, audios: 0 }), person('Beto', { plans: 0, gossip: 0, deleted: 0, audios: 0 })],
    }),
  }), NO_EDITS);
  assert.deepEqual(ids(bare), ['year', 'streak', 'starts', 'replies', 'length', 'vocabulary', 'affection']);
});

test('nicknames replace names everywhere and removed cards disappear', () => {
  const edits = { nicknames: { Ana: 'Anita', Beto: ' ' }, removed: ['plans'] };
  const deck = buildDeck(payload(), edits);
  assert.ok(!ids(deck).includes('plans'));
  const starts = deck.find(c => c.id === 'starts')!.layout;
  assert.deepEqual(starts.type === 'bars' && starts.items.map(i => i[0]), ['Anita', 'Beto']);
  const funniest = deck.find(c => c.id === 'funniest')!.layout;
  assert.match(JSON.stringify(funniest), /Beto/);
  const first = deck.find(c => c.id === 'first')!.layout;
  assert.match(JSON.stringify(first), /Anita/);
});

test('long text stays inside what the layouts can draw', () => {
  const long = 'x'.repeat(2_000);
  const deck = buildDeck(payload({ ai: { ...payload().ai!, funniest: moment('Ana', long, long) } }), NO_EDITS);
  const funniest = deck.find(c => c.id === 'funniest')!;
  assert.ok(funniest.line.length <= 130);
  const quotes = funniest.layout.type === 'quotes' ? funniest.layout.quotes : [];
  assert.ok(quotes.every(q => q.text.length <= 220));
});

test('cutting text never splits an emoji in two', () => {
  const deck = buildDeck(payload({ ai: { ...payload().ai!, funniest: moment('Ana', 'jaja', `a${'😂'.repeat(200)}`) } }), NO_EDITS);
  const line = deck.find(c => c.id === 'funniest')!.line;
  assert.ok(line.length <= 130);
  assert.ok(line.endsWith('😂…'));
});

test('quotes stop where the card has no room left', () => {
  const quote = (text: string) => ({ at: Date.UTC(2026, 10, 3, 2, 15), author: 'Ana', text });
  const short = { quotes: Array.from({ length: 6 }, () => quote('ok')), why: 'x' };
  const long = { quotes: Array.from({ length: 4 }, () => quote('y'.repeat(150))), why: 'x' };
  const count = (deep: typeof short) => {
    const layout = buildDeck(payload({ ai: { ...payload().ai!, deep } }), NO_EDITS).find(c => c.id === 'deep')!.layout;
    return layout.type === 'quotes' ? layout.quotes.length : 0;
  };
  assert.equal(count(short), 4);
  assert.equal(count(long), 2);
});

test('when several quotes are kept, each is cut shorter', () => {
  const quote = (text: string) => ({ at: Date.UTC(2026, 10, 3, 2, 15), author: 'Ana', text });
  const texts = (quotes: ReturnType<typeof quote>[]) => {
    const layout = buildDeck(payload({ ai: { ...payload().ai!, deep: { quotes, why: 'x' } } }), NO_EDITS).find(c => c.id === 'deep')!.layout;
    return layout.type === 'quotes' ? layout.quotes.map(q => q.text) : [];
  };
  const pair = texts([quote('z'.repeat(200)), quote('w'.repeat(200))]);
  assert.equal(pair.length, 2);
  assert.ok(pair.every(text => text.length <= 140 && text.endsWith('…')));
  assert.equal(texts([quote('z'.repeat(200))])[0].length, 200);
});

test('nicknames also reach the words the AI wrote', () => {
  const ai = { ...payload().ai!, deep: moment('Ana', 'hola', 'Ana y Beto, no Anabel'), verdict: { title: 'Ana manda', text: 'Beto obedece.' } };
  const deck = buildDeck(payload({ ai }), { nicknames: { Ana: 'A', Beto: 'B' }, removed: [] });
  assert.equal(deck.find(c => c.id === 'deep')!.line, 'A y B, no Anabel');
  assert.deepEqual(deck.find(c => c.id === 'verdict')!.layout, { type: 'title', title: ['A manda'] });
  assert.equal(deck.find(c => c.id === 'verdict')!.line, 'B obedece.');
});

test('a short silence is counted in hours', () => {
  const silence = { ms: 13 * 3_600_000, from: 0, to: 13 * 3_600_000, brokenBy: 'Ana' };
  const card = buildDeck(payload({ recap: recap({ silence }) }), NO_EDITS).find(c => c.id === 'silence')!;
  assert.deepEqual(card.layout, { type: 'stat', value: 13, suffix: '', unit: 'horas' });
  assert.equal(card.line, 'Ana lo rompió. Valiente.');
});

test('without nicknames, cards show the names the AI saw, never a phone number', () => {
  const phone = '+52 33 1111 2222';
  const people = [person('Ana', { startedConversations: 35 }), person(phone, { startedConversations: 27 })];
  const silence = { ms: 3 * 86_400_000, from: 0, to: 0, brokenBy: phone };
  const meter = [{ name: 'Ana', percent: 65 }, { name: phone, percent: 35 }];
  const ai = { ...payload().ai!, funniest: moment(phone, 'jaja', 'Persona 1 se rió') };
  const data = payload({
    recap: recap({ people, silence, meter }), shown: { Ana: 'Ana', [phone]: 'Persona 1' }, ai,
    first: { author: phone, at: Date.UTC(2026, 0, 1), text: 'hola' },
  });
  const deck = buildDeck(data, NO_EDITS);
  assert.doesNotMatch(JSON.stringify(deck), /1111|2222/);
  const byId = (id: string) => deck.find(c => c.id === id)!;
  assert.equal(byId('year').kicker, 'Su 2026 · Ana y Persona 1');
  assert.deepEqual(byId('meter').layout, { type: 'bars', unit: '% de interés', items: [['Ana', 65], ['Persona 1', 35]] });
  assert.equal(byId('silence').line, 'Persona 1 lo rompió. Valiente.');
  assert.match(JSON.stringify(byId('first').layout), /Persona 1 · 1 de enero/);
  assert.match(JSON.stringify(byId('replies').layout), /de Persona 1/);

  const named = buildDeck(data, { nicknames: { [phone]: 'Primo' }, removed: [] });
  assert.equal(named.find(c => c.id === 'funniest')!.line, 'Primo se rió');
  assert.match(JSON.stringify(named.find(c => c.id === 'first')!.layout), /Primo · 1 de enero/);
});

test('a nickname replaces both the real and the shown name, whole words, in every text', () => {
  const ai = {
    ...payload().ai!,
    deep: moment('Ana', 'Ana, dile a Beto', 'Persona 1 y Beto, no Persona 10'),
    verdict: { title: 'Ana manda', text: 'Persona 1 obedece.' },
  };
  const data = payload({ ai, shown: { Ana: 'Ana', Beto: 'Persona 1' }, first: { author: 'Ana', at: 0, text: 'hola Beto' } });
  const deck = buildDeck(data, { nicknames: { Ana: 'A', Beto: 'B' }, removed: [] });
  const byId = (id: string) => deck.find(c => c.id === id)!;
  assert.equal(byId('deep').line, 'B y B, no Persona 10');
  const quote = byId('deep').layout;
  assert.equal(quote.type === 'quotes' && quote.quotes[0].text, 'A, dile a B');
  const first = byId('first').layout;
  assert.equal(first.type === 'quotes' && first.quotes[0].text, 'hola B');
  assert.equal(byId('verdict').line, 'B obedece.');
});

test('a silence under twelve hours is no card', () => {
  const silenceOf = (hours: number) => {
    const silence = { ms: hours * 3_600_000, from: 0, to: 0, brokenBy: 'Ana' };
    return buildDeck(payload({ recap: recap({ silence }) }), NO_EDITS).find(c => c.id === 'silence');
  };
  assert.equal(silenceOf(11.9), undefined);
  assert.deepEqual(silenceOf(12)!.layout, { type: 'stat', value: 12, suffix: '', unit: 'horas' });
  assert.deepEqual(silenceOf(47)!.layout, { type: 'stat', value: 47, suffix: '', unit: 'horas' });
  assert.deepEqual(silenceOf(48)!.layout, { type: 'stat', value: 2, suffix: '', unit: 'días' });
});

test('one of something is said in the singular', () => {
  const one = person('Ana', { plans: 1, gossip: 1 });
  const data = payload({
    recap: recap({ streak: { days: 1, from: 0, to: 0 }, deepNights: 1, people: [one, person('Beto', { plans: 0, gossip: 0 })] }),
  });
  const unit = (id: string) => {
    const layout = buildDeck(data, NO_EDITS).find(c => c.id === id)!.layout;
    return layout.type === 'stat' ? `${layout.value} ${layout.unit}` : '';
  };
  assert.equal(unit('streak'), '1 día seguido');
  assert.equal(unit('nights'), '1 madrugada');
  assert.equal(unit('plans'), '1 plan');
  assert.equal(unit('gossip'), '1 chisme');
});
