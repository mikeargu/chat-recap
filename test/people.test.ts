import assert from 'node:assert/strict';
import { test } from 'node:test';
import { personStats } from '../src/stats/people.js';
import { emojisIn, longestLaugh } from '../src/stats/phrases.js';
import { cutYear } from '../src/year.js';
import { msg } from './helpers.js';

test('finds laughs but not ordinary words', () => {
  assert.equal(longestLaugh('JAJAJAJA no manches jaja'), 'jajajaja');
  assert.equal(longestLaugh('jajsjajs'), 'jajsjajs');
  assert.equal(longestLaugh('hasta la casa'), null);
});

test('keeps joined and toned emojis whole', () => {
  const family = '\u{1F468}‍\u{1F469}‍\u{1F467}';
  const heart = '❤️';
  const wave = '\u{1F44B}\u{1F3FD}';
  assert.deepEqual(emojisIn(`a ${family}${heart} b${wave}`), [family, heart, wave]);
});

test('counts flags and keycaps as emojis', () => {
  const flags = ['\u{1F1F2}\u{1F1FD}', '\u{1F1E8}\u{1F1F4}'];
  const keycaps = ['1\uFE0F\u20E3', '#\uFE0F\u20E3', '*\u20E3'];
  assert.deepEqual(emojisIn(`${flags.join('')} 123 #4 * ${keycaps.join(' ')}`), [...flags, ...keycaps]);
});

test('counts \u00A9, \u00AE and \u2122 only when written as emojis', () => {
  assert.deepEqual(emojisIn('Marca\u2122 \u00A9 2026 \u00AE'), []);
  const asEmoji = ['\u00A9\uFE0F', '\u00AE\uFE0F', '\u2122\uFE0F'];
  assert.deepEqual(emojisIn(asEmoji.join(' ')), asEmoji);
});

test('counts each person', () => {
  const [ana, beto] = personStats(cutYear([
    msg(0, '2026-05-01 01:00', 'Ana', 'te quiero mucho 😂😂'),
    msg(1, '2026-05-01 01:01', 'Ana', 'Hay que vernos'),
    msg(2, '2026-05-01 01:02', 'Ana', 'no le digas a nadie'),
    msg(3, '2026-05-01 01:03', 'Beto', 'Perdón, pinche tráfico'),
    msg(4, '2026-05-01 01:04', 'Beto', '', 'audio'),
    msg(5, '2026-05-01 15:00', 'Ana', '', 'deleted'),
    msg(6, '2026-05-01 15:01', 'Ana', 'te extraño jajaja'),
  ]));
  assert.equal(ana.name, 'Ana');
  assert.equal(ana.messages, 5);
  assert.equal(ana.longestBurst, 3);
  assert.equal(ana.startedConversations, 2);
  assert.equal(ana.nightMessages, 3);
  assert.deepEqual([ana.love, ana.miss, ana.plans, ana.gossip, ana.laughs, ana.deleted], [1, 1, 1, 1, 2, 1]);
  assert.deepEqual(ana.topEmojis, ['😂']);
  assert.equal(ana.longestLaugh, 'jajaja');
  assert.deepEqual([beto.sorry, beto.curses, beto.audios, beto.startedConversations], [1, 1, 1, 0]);
});

test('treats non-breaking spaces as spaces in phrases', () => {
  const [ana] = personStats(cutYear([
    msg(0, '2026-05-01 10:00', 'Ana', 'te quiero'),
    msg(1, '2026-05-01 10:01', 'Ana', 'te extraño'),
    msg(2, '2026-05-01 10:02', 'Ana', 'hay que vernos'),
    msg(3, '2026-05-01 10:03', 'Ana', 'lo siento, no le digas a nadie'),
    msg(4, '2026-05-01 10:04', 'Beto'),
  ]));
  assert.deepEqual([ana.love, ana.miss, ana.plans, ana.sorry, ana.gossip], [1, 1, 1, 1, 1]);
});
