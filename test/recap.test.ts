import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Person } from '../src/stats/people.js';
import { buildRecap, interest } from '../src/stats/recap.js';
import type { Message } from '../src/types.js';
import { cutYear } from '../src/year.js';
import { at, msg } from './helpers.js';

const day = (d: number) => `2026-06-${String(d).padStart(2, '0')}`;

function groupChat(): Message[] {
  const usual = Array.from({ length: 20 }, (_, i) => [
    msg(i * 3, `${day(i + 1)} 10:00`, 'Ana'),
    msg(i * 3 + 1, `${day(i + 1)} 10:01`, 'Beto'),
    msg(i * 3 + 2, `${day(i + 1)} 12:00`, 'Caro'),
  ]).flat();
  const ignored = [21, 22, 23].map(d => msg(100 + d, `${day(d)} 10:00`, 'Beto'));
  const rename: Message = {
    id: 200, at: at('2026-06-02 09:00'), author: null, kind: 'system', text: '',
    event: { type: 'rename', who: 'Ana', name: 'Los de siempre' },
  };
  return [...usual, msg(99, '2026-06-01 10:02', 'Ana'), ...ignored, rename];
}

test('gives the group awards', () => {
  const { group, meter } = buildRecap(cutYear(groupChat()));
  assert.equal(meter, null);
  assert.deepEqual(
    [group?.loudest, group?.quietest, group?.killer, group?.reviver, group?.ignored, group?.owl],
    ['Beto', 'Caro', 'Caro', 'Ana', 'Beto', null],
  );
  assert.deepEqual(group?.duo, { people: ['Ana', 'Beto'], times: 21 });
  assert.deepEqual(group?.names, ['Los de siempre']);
  assert.deepEqual(group?.door, []);
});

test('lists who came and went, as the notice names them', () => {
  const notice = (id: number, when: string, type: 'join' | 'remove', who: string): Message =>
    ({ id, at: at(when), author: null, kind: 'system', text: '', event: { type, who } });
  const { group } = buildRecap(cutYear([
    ...groupChat(),
    notice(201, '2026-06-03 09:00', 'join', 'Caro y Dani'),
    notice(202, '2026-06-04 09:00', 'remove', 'Tú'),
  ]));
  assert.deepEqual(group?.door, [
    { type: 'join', who: 'Caro y Dani', at: at('2026-06-03 09:00') },
    { type: 'remove', who: 'Tú', at: at('2026-06-04 09:00') },
  ]);
});

const person = (
  name: string,
  startedConversations: number,
  typicalReply: number | null,
  rest: Partial<Person> = {},
) => ({ name, startedConversations, typicalReply, chars: 100, love: 1, miss: 0, ...rest }) as Person;

test('the interest meter averages four shares', () => {
  assert.deepEqual(interest([person('Ana', 3, 60_000), person('Beto', 1, 180_000)]), [
    { name: 'Ana', percent: 63 },
    { name: 'Beto', percent: 37 },
  ]);
});

test('the interest meter copes with instant or missing replies and empty signals', () => {
  const percents = (a: number | null, b: number | null) =>
    interest([person('Ana', 1, a), person('Beto', 1, b)])?.map(p => p.percent);
  assert.deepEqual(percents(0, 0), [50, 50]);
  assert.deepEqual(percents(null, null), [50, 50]);
  assert.deepEqual(percents(0, null), [50, 50]);
  assert.deepEqual(percents(0, 60_000), [63, 37]);
  const nothing = { chars: 0, love: 0 };
  assert.equal(interest([person('Ana', 0, 0, nothing), person('Beto', 0, null, nothing)]), null);
});

test('the result carries no message text', () => {
  const recap = buildRecap(cutYear([
    msg(0, '2026-01-02 10:00', 'Ana', 'secreto uno'),
    msg(1, '2026-01-02 10:01', 'Beto', 'secreto dos'),
  ]));
  assert.equal(recap.group, null);
  assert.deepEqual(recap.first, { id: 0, at: at('2026-01-02 10:00'), author: 'Ana' });
  assert.equal(JSON.stringify(recap).includes('secreto'), false);
});
