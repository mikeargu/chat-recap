import assert from 'node:assert/strict';
import { test } from 'node:test';
import { personStats, type Person } from '../src/stats/people.js';
import type { Phrase } from '../src/stats/phrases.js';
import { cutYear } from '../src/year.js';
import { msg } from './helpers.js';

/** The numbers of someone who wrote only this message. */
const wrote = (text: string): Person =>
  personStats(cutYear([
    msg(0, '2026-05-01 10:00', 'Ana', text),
    msg(1, '2026-05-01 10:01', 'Beto', '', 'audio'),
  ])).find(p => p.name === 'Ana')!;

type Counter = Phrase | 'laughs';

function check(counter: Counter, counted: readonly string[], ignored: readonly string[] = []) {
  const wrong = (texts: readonly string[], expected: number) =>
    texts.filter(text => wrote(text)[counter] !== expected);
  assert.deepEqual({ missed: wrong(counted, 1), extra: wrong(ignored, 0) }, { missed: [], extra: [] });
}

test('plans are only about meeting up as friends', () => {
  check(
    'plans',
    [
      'hay que vernos', 'tenemos que juntarnos', 'deberíamos salir un día', 'a ver cuando nos vemos',
      'hay que salir', 'hay que salir!', 'tenemos que salir algún día', 'hay que salir juntos',
      'hay que salir pronto', 'deberíamos salir a tomar algo', 'hay que salir a cenar algo',
      'hay que salir a comer algo', 'hay que salir 🍻',
    ],
    [
      'hay que salir a las 7', 'hay que salir ya o no llegamos', 'hay que salir de dudas',
      'no hay que salir', 'tenemos que salir temprano al aeropuerto', 'no hay que vernos',
    ],
  );
});

test('love is not a request that starts with "te quiero"', () => {
  check(
    'love',
    ['te quiero', 'te quiero mucho', 'te amo', 'los amo', 'las quiero', 'tqm', 'tqmm', 'te quieroooo'],
    [
      'te quiero preguntar', 'te quiero ver', 'te quiero pedir', 'te quiero decir', 'te quiero decirte algo',
      'no te quiero molestar', 'ya no te quiero oír', 'ya no te quiero',
    ],
  );
});

test('missing someone also counts in the past', () => {
  check('miss', ['te extraño', 'te extrañé', 'me haces falta']);
});

test('only real apologies count', () => {
  check(
    'sorry',
    ['perdón', 'perdóname', 'perdón por tardar', 'discúlpame', 'lo siento mucho', 'lo siento', 'sorry'],
    [
      '¿perdón?', 'disculpa, ¿a qué hora es?', 'disculpa la molestia', 'perdona, ¿eres Ana?',
      'lo siento mucho por tu abuelo', 'no pido perdón', 'lo siento raro al coche',
    ],
  );
});

test('gossip leaves out former bosses and ordinary "no sabes lo que"', () => {
  check(
    'gossip',
    [
      'mi ex', 'vi a mi ex ayer', 'no sabes lo que pasó', 'no sabes lo que me pasó', 'no sabes lo que me enteré',
      'no sabes lo que me contaron', 'no sabes lo que hizo',
    ],
    [
      'mi ex jefe', 'mi ex compañero', 'mi ex compañera', 'mi ex maestro', 'mi ex escuela', 'mi ex trabajo',
      'mi ex-jefe', 'no sabes lo que cuesta', 'no sabes lo que te quiero',
    ],
  );
});

test('counts Mexican curses', () => {
  check('curses', ['no mames', 'pinches cosas', 'qué chingón', 'qué chingadera', 'qué pendejada'], ['no me mandes']);
});

test('counts the other ways of laughing', () => {
  check('laughs', ['ja ja ja', 'jaaaaa', 'xd', 'XDDD', 'jajaja'], ['Hajj', 'ya', 'ja']);
});

test('keeps only 30 characters of the longest laugh', () => {
  assert.equal(wrote('ja'.repeat(40)).longestLaugh, 'ja'.repeat(15));
});

test('laughs and phrases ignore links', () => {
  const link = 'https://ejemplo.com/jajaja/chisme?x=sorry www.ejemplo.com/xd';
  const ana = wrote(`mira ${link}`);
  assert.deepEqual([ana.laughs, ana.longestLaugh, ana.gossip, ana.sorry], [0, null, 0, 0]);
});

test('text written by the app counts as a message but not as writing', () => {
  const appTexts = [
    'Llamada de voz. 5 min',
    'Llamada de voz. 5\u00A0min',
    'Videollamada. Sin respuesta',
    'Voice call. 1 hr 3 min',
    'Video call. No answer',
    'https://maps.google.com/?q=0,0',
    'Ubicación: https://maps.google.com/?q=0,0',
    'Location: https://maps.app.goo.gl/abc123',
    'ENCUESTA:\n¿Hay que vernos?\nOPCIÓN: te quiero (1 voto)',
    'POLL:\nmi ex?\nOPTION: jajaja (0 votes)',
    'null',
  ];
  const counted = appTexts.filter(text => {
    const ana = wrote(text);
    const writing = [ana.chars, ana.averageLength, ana.laughs, ana.love, ana.plans, ana.gossip];
    return ana.messages !== 1 || writing.some(n => n !== 0);
  });
  assert.deepEqual(counted, []);
});

test('a typed message that only mentions a call or a poll still counts', () => {
  const typed = ['Llamada de voz mañana', 'Encuesta: ¿quién va?', 'ven https://maps.google.com/?q=1,2', 'nullo'];
  assert.deepEqual(typed.filter(text => wrote(text).chars !== text.length), []);
});
