import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capLines, truncate, wrap } from '../src/web/canvas-text.js';
import { buildDeck } from '../src/web/cards.js';
import { drawCard, H } from '../src/web/draw.js';
import { PAD, paintLayout, W } from '../src/web/layouts.js';
import { NO_EDITS, type Card } from '../src/web/model.js';
import { ES } from '../src/web/words.js';
import { payload, recap } from './fixtures-web.js';

/**
 * A stand-in for a canvas: every method does nothing, fillText is recorded, and a text is as
 * wide as its UTF-16 length times `perChar` times the font size in px (1 when no font is set).
 */
function fakeCtx(perChar = 1) {
  const drawn: { text: string; x: number; y: number; width: number }[] = [];
  const state: Record<string | symbol, unknown> = {};
  const size = (): number => Number(/(\d+)px/.exec(String(state.font ?? ''))?.[1] ?? 1);
  const widthOf = (text: string): number => text.length * perChar * size();
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key === 'measureText') return (text: string) => ({ width: widthOf(text) });
      if (key === 'fillText') return (text: string, x: number, y: number) => {
        drawn.push({ text, x, y, width: widthOf(text) });
      };
      return key in target ? target[key] : () => {};
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, drawn };
}

const hasLoneHalf = (text: string): boolean => /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text);

test('truncate drops whole emoji, never half of one', () => {
  const { ctx } = fakeCtx();
  assert.equal(truncate(ctx, 'ab😂😂', 4), 'ab…');
  assert.equal(truncate(ctx, 'x👨‍👩‍👧y', 9), 'x…');
  assert.equal(truncate(ctx, 'corto', 9), 'corto');
  for (let width = 2; width < 12; width++) assert.ok(!hasLoneHalf(truncate(ctx, 'a😂b😂c😂d😂', width)), String(width));
});

test('capLines keeps at most the lines asked for and ends the last kept one with "…"', () => {
  const { ctx } = fakeCtx();
  const lines = wrap(ctx, 'aaa bbb ccc ddd eee', 7);
  assert.deepEqual(lines, ['aaa bbb', 'ccc ddd', 'eee']);
  assert.deepEqual(capLines(ctx, lines, 7, 3), lines);
  assert.deepEqual(capLines(ctx, lines, 7, 2), ['aaa bbb', 'ccc…']);
  assert.deepEqual(capLines(ctx, ['aa', 'bb'], 7, 1), ['aa…']);
});

const card = (line: string, layout: Card['layout'] = { type: 'title', title: ['T'] }): Card =>
  ({ id: 'verdict', kicker: 'Veredicto', line, isPrivate: false, layout });

test('the line of a card stops at four lines, above the footer', () => {
  const { ctx, drawn } = fakeCtx(0.6);
  drawCard(ctx, card('palabra '.repeat(20).trim()), 0, 1, false, ES.chrome);
  const footer = drawn.find(d => d.text === ES.chrome.footer)!;
  const lines = drawn.filter(d => d.y >= 1_550 && d !== footer);
  assert.equal(lines.length, 4);
  assert.ok(lines[3].text.endsWith('…'));
  // A 48 px line needs about 15 px below its baseline; the footer's strip starts 50 px above its own.
  assert.ok(lines.every(d => d.y + 15 < footer.y - 50));
  assert.equal(footer.y, H - 100);
});

test('a quote that does not fit ends with "…"', () => {
  const { ctx, drawn } = fakeCtx(0.6);
  const quotes = [{ label: 'Ana · 1 de enero, 10:00', text: 'palabra '.repeat(40).trim() }];
  paintLayout(ctx, { type: 'quotes', quotes }, { fg: '#fff', accent: '#000', locale: 'es-MX' }, 1);
  const text = drawn.filter(d => d.text !== quotes[0].label);
  assert.equal(text.length, 6);
  assert.ok(text[5].text.endsWith('…'));
  assert.ok(text.every(d => !d.text.endsWith('”') || d === text[5]));
});

test('the awards card renders six complete names and titles inside the card', () => {
  const title = 'Cronista de las mejores excursiones';
  const awards = Array.from({ length: 6 }, (_, i) => ({
    name: `Mariana de los Ríos y Villaseñor ${i + 1}`,
    title: i === 5 ? 'W'.repeat(40) : `${title} ${i + 1}`,
    why: '',
  }));
  const data = payload({ recap: recap({ isGroup: true }), ai: { ...payload().ai!, awards } });
  const awardCard = buildDeck(data, NO_EDITS).find(c => c.id === 'awards')!;
  const { ctx, drawn } = fakeCtx(0.6);
  drawCard(ctx, awardCard, 0, 1, false, ES.chrome);
  const text = drawn.slice(1, drawn.findIndex(d => d.text === awardCard.line));
  const nameAt = awards.map(a => text.findIndex(d => d.text === a.name));

  assert.ok(nameAt.every(i => i >= 0), 'each full name appears on its own line');
  for (const [i, award] of awards.entries()) {
    const lines = text.slice(nameAt[i] + 1, nameAt[i + 1] ?? text.length);
    assert.equal(lines.map(d => d.text).join(' '), award.title);
  }
  assert.ok(nameAt[1] > nameAt[0] + 2, 'the long title wraps');
  assert.ok(text.every(d => d.x + d.width <= W - PAD));
  assert.ok(text.every((d, i) => i === 0 || d.y > text[i - 1].y));
  assert.ok(text.at(-1)!.y + 30 < drawn.find(d => d.text === awardCard.line)!.y);
});
