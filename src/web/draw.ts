import { capLines, fit, wrap } from './canvas-text.js';
import { BODY, DISPLAY, ease, H, INNER, PAD, paintLayout, reveal, W } from './layouts.js';
import type { Card, Chrome } from './model.js';

export { H, W };

/** The line under the layout starts at 1550, 64 px apart: a fifth line would run into the footer. */
const LINE_TOP = 1_550;
const LINE_STEP = 64;
const MAX_CARD_LINES = 4;

/** The sunset colors, one card after another. */
const COLORS: readonly (readonly [bg: string, fg: string, accent: string])[] = [
  ['#c8402f', '#fff3e4', '#ffe29a'], ['#2a1438', '#fff3e4', '#ffa552'], ['#ffd66b', '#2a1438', '#a8325a'],
  ['#7a2e5d', '#fff3e4', '#ffd66b'], ['#ffae63', '#2a1438', '#6d2454'],
];

function arcs(ctx: CanvasRenderingContext2D, color: string, t: number): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 70;
  ctx.globalAlpha = 0.45;
  [[W + 40, 140, 300], [-60, H - 180, 380]].forEach(([x, y, r], i) => {
    ctx.beginPath();
    ctx.arc(x, y, r * (0.6 + 0.4 * t), i * 2, i * 2 + Math.PI * 1.7 * t);
    ctx.stroke();
  });
  ctx.restore();
}

export function drawCard(ctx: CanvasRenderingContext2D, card: Card, index: number, t: number, hidden: boolean, chrome: Chrome): void {
  const [bg, fg, accent] = COLORS[index % COLORS.length];
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  arcs(ctx, accent, ease(t));
  reveal(ctx, t, 0, () => {
    ctx.fillStyle = fg;
    fit(ctx, card.kicker, BODY, 48, INNER, 800);
    ctx.fillText(card.kicker, PAD, 270);
  });
  if (hidden) {
    ctx.fillStyle = accent;
    ctx.font = `900 110px ${DISPLAY}`;
    // The title may need several lines; the last one stays just above the hint.
    const title = wrap(ctx, chrome.hiddenTitle, INNER);
    title.forEach((line, i) => ctx.fillText(line, PAD, 850 - (title.length - 1 - i) * 120));
    ctx.fillStyle = fg;
    ctx.font = `600 52px ${BODY}`;
    wrap(ctx, chrome.hiddenText, INNER).forEach((line, i) => ctx.fillText(line, PAD, 960 + i * 70));
  } else {
    paintLayout(ctx, card.layout, { fg, accent, locale: chrome.locale }, t);
    reveal(ctx, t, 0.6, () => {
      ctx.fillStyle = fg;
      ctx.font = `700 48px ${BODY}`;
      capLines(ctx, wrap(ctx, card.line, INNER), INNER, MAX_CARD_LINES)
        .forEach((line, i) => ctx.fillText(line, PAD, LINE_TOP + i * LINE_STEP));
    });
  }
  // A solid strip keeps the arcs from running through the footer.
  fit(ctx, chrome.footer, BODY, 32, INNER, 600);
  ctx.fillStyle = bg;
  ctx.fillRect(PAD - 20, H - 150, ctx.measureText(chrome.footer).width + 40, 76);
  ctx.fillStyle = fg;
  ctx.fillText(chrome.footer, PAD, H - 100);
  ctx.restore();
}

/** Clips to the circle through which the next card appears, `p` from 0 to 1. */
export function clipWipe(ctx: CanvasRenderingContext2D, p: number): void {
  ctx.beginPath();
  ctx.arc(W, H, Math.hypot(W, H) * p, 0, Math.PI * 2);
  ctx.clip();
}
