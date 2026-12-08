import { capLines, fit, truncate, wrap } from './canvas-text.js';
import type { Layout } from './model.js';

export const W = 1080;
export const H = 1920;
export const PAD = 96;
export const INNER = W - PAD * 2;
export const DISPLAY = '"Arial Black", Impact, sans-serif';
export const BODY = '"Avenir Next", system-ui, sans-serif';

export interface Style { fg: string; accent: string; locale: string }

export const ease = (x: number): number => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);

/** Fade and rise, starting `delay` into the card animation. */
export function reveal(ctx: CanvasRenderingContext2D, t: number, delay: number, paint: (p: number) => void): void {
  const p = ease((t - delay) / 0.35);
  ctx.save();
  ctx.globalAlpha = p;
  ctx.translate(0, (1 - p) * 60);
  paint(p);
  ctx.restore();
}

function countUp(value: number, t: number, locale: string): string {
  const digits = Number.isInteger(value) ? 0 : 1;
  return (value * ease((t - 0.1) / 0.7)).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

type Painter<T extends Layout['type']> =
  (ctx: CanvasRenderingContext2D, layout: Extract<Layout, { type: T }>, style: Style, t: number) => void;

const title: Painter<'title'> = (ctx, layout, s, t) => layout.title.forEach((text, i) => reveal(ctx, t, 0.1 + i * 0.12, () => {
  fit(ctx, text, DISPLAY, 170, INNER);
  ctx.fillStyle = i ? s.accent : s.fg;
  ctx.fillText(text, PAD, 800 + i * 200);
}));

const stat: Painter<'stat'> = (ctx, layout, s, t) => {
  reveal(ctx, t, 0.1, () => {
    fit(ctx, layout.value.toLocaleString(s.locale) + layout.suffix, DISPLAY, 420, INNER);
    ctx.fillStyle = s.accent;
    ctx.fillText(countUp(layout.value, t, s.locale) + layout.suffix, PAD, 900);
  });
  reveal(ctx, t, 0.3, () => {
    ctx.fillStyle = s.fg;
    ctx.font = `700 64px ${BODY}`;
    wrap(ctx, layout.unit, INNER).forEach((line, i) => ctx.fillText(line, PAD, 1030 + i * 80));
  });
};

const grid: Painter<'grid'> = (ctx, layout, s, t) => layout.items.forEach(([value, label], i) => reveal(ctx, t, 0.1 + i * 0.1, () => {
  const x = PAD + (i % 2) * (INNER / 2);
  const y = 640 + Math.floor(i / 2) * 370;
  fit(ctx, value.toLocaleString(s.locale), DISPLAY, 170, INNER / 2 - 40);
  ctx.fillStyle = s.accent;
  ctx.fillText(typeof value === 'number' ? countUp(value, t, s.locale) : value, x, y);
  ctx.fillStyle = s.fg;
  ctx.font = `600 42px ${BODY}`;
  wrap(ctx, label, INNER / 2 - 30).forEach((line, j) => ctx.fillText(line, x, y + 70 + j * 52));
}));

const bars: Painter<'bars'> = (ctx, layout, s, t) => {
  const max = Math.max(...layout.items.map(([, value]) => value), 1);
  // A word unit ("mensajes") is drawn once below the bars; a symbol ("%") stays by each number.
  const isWord = /\p{L}/u.test(layout.unit);
  const count = layout.items.length;
  if (isWord) reveal(ctx, t, 0.08 + count * 0.08, () => {
    ctx.fillStyle = s.fg;
    ctx.font = `600 42px ${BODY}`;
    ctx.fillText(truncate(ctx, layout.unit, INNER), PAD, 480 + count * 170 + 10);
  });
  layout.items.forEach(([name, value], i) => reveal(ctx, t, 0.08 + i * 0.08, p => {
    const y = 480 + i * 170;
    const amount = value.toLocaleString(s.locale) + (isWord ? '' : layout.unit);
    ctx.fillStyle = s.fg;
    ctx.font = `800 54px ${BODY}`;
    ctx.fillText(truncate(ctx, name, INNER - ctx.measureText(amount).width - 40), PAD, y);
    ctx.textAlign = 'right';
    ctx.fillText(amount, W - PAD, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = s.accent;
    ctx.fillRect(PAD, y + 28, INNER * (value / max) * p, 48);
  }));
};

/** The largest size, from `max` down to 40, at which the text needs at most `maxLines`; past that, it ends in "…". */
function shrink(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines: number): { size: number; lines: string[] } {
  for (let size = max; ; size -= 4) {
    ctx.font = `900 ${size}px ${DISPLAY}`;
    const lines = wrap(ctx, text, INNER);
    if (lines.length <= maxLines || size <= 40) return { size, lines: capLines(ctx, lines, INNER, maxLines) };
  }
}

const quotes: Painter<'quotes'> = (ctx, layout, s, t) => {
  const isPair = layout.quotes.length > 1;
  let y = 520;
  layout.quotes.forEach((quote, i) => reveal(ctx, t, 0.1 + i * 0.3, () => {
    ctx.fillStyle = s.accent;
    ctx.font = `700 44px ${BODY}`;
    ctx.fillText(truncate(ctx, quote.label, INNER), PAD, y);
    ctx.fillStyle = s.fg;
    const { size, lines } = shrink(ctx, `“${quote.text}”`, isPair ? 68 : 90, isPair ? 4 : 6);
    lines.forEach((line, j) => ctx.fillText(truncate(ctx, line, INNER), PAD, y + (j + 1) * size * 1.25));
    y += (lines.length + 1) * size * 1.25 + 90;
  }));
};

const list: Painter<'list'> = (ctx, layout, s, t) => layout.items.forEach((text, i) => reveal(ctx, t, 0.1 + i * 0.15, () => {
  const y = 560 + i * 140;
  ctx.fillStyle = s.accent;
  ctx.fillRect(PAD, y - 62, 18, 90);
  ctx.fillStyle = s.fg;
  ctx.font = `700 52px ${BODY}`;
  ctx.fillText(truncate(ctx, text, INNER - 50), PAD + 50, y);
}));

const awards: Painter<'awards'> = (ctx, layout, s, t) => layout.items.forEach(({ name, title }, i) => reveal(ctx, t, 0.1 + i * 0.11, () => {
  const x = PAD + 50;
  const width = W - PAD - x;
  const y = 510 + i * 164;
  const titleSize = 52;
  const lineHeight = 54;
  ctx.font = `700 ${titleSize}px ${BODY}`;
  const [first, ...rest] = wrap(ctx, title, width);
  const lines = rest.length ? [first, rest.join(' ')] : [first];

  ctx.fillStyle = s.accent;
  ctx.fillRect(PAD, y - 32, 18, 100 + (lines.length - 1) * lineHeight);
  ctx.fillStyle = s.fg;
  fit(ctx, name, BODY, 36, width, 600);
  ctx.fillText(name, x, y);
  lines.forEach((line, j) => {
    fit(ctx, line, BODY, titleSize, width, 700);
    ctx.fillText(line, x, y + 60 + j * lineHeight);
  });
}));

export function paintLayout(ctx: CanvasRenderingContext2D, layout: Layout, style: Style, t: number): void {
  const painters = { title, stat, grid, bars, quotes, list, awards };
  (painters[layout.type] as unknown as Painter<Layout['type']>)(ctx, layout, style, t);
}
