export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  return text.split(' ').reduce<string[]>((lines, word) => {
    const last = lines[lines.length - 1];
    const joined = last ? `${last} ${word}` : word;
    if (!last || ctx.measureText(joined).width <= width) return [...lines.slice(0, -1), joined];
    return [...lines, word];
  }, ['']);
}

/** Sets the largest font, up to `max`, at which the text fits on one line. */
export function fit(ctx: CanvasRenderingContext2D, text: string, family: string, max: number, width: number, weight = 900): void {
  ctx.font = `${weight} ${max}px ${family}`;
  const size = Math.min(max, Math.floor((max * width) / Math.max(ctx.measureText(text).width, 1)));
  ctx.font = `${weight} ${size}px ${family}`;
}

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

/** What a reader sees as one character: a whole emoji, flags and families included; code points without Segmenter. */
const characters = (text: string): string[] =>
  segmenter ? [...segmenter.segment(text)].map(part => part.segment) : [...text];

/** The text cut to `width` with "…", dropping whole characters so an emoji never breaks in two. */
export function truncate(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  const kept = characters(text);
  while (kept.length > 1 && ctx.measureText(`${kept.join('').trimEnd()}…`).width > width) kept.pop();
  return `${kept.join('').trimEnd()}…`;
}

/** The line with "…" at its end, giving up its last word if there is no room for both. */
function ended(ctx: CanvasRenderingContext2D, line: string, width: number): string {
  const text = line.trimEnd();
  const space = text.lastIndexOf(' ');
  const fits = ctx.measureText(`${text}…`).width <= width;
  return truncate(ctx, `${fits || space <= 0 ? text : text.slice(0, space).trimEnd()}…`, width);
}

/** At most `max` lines; when some are left out, the last one kept ends with "…". */
export function capLines(ctx: CanvasRenderingContext2D, lines: readonly string[], width: number, max: number): string[] {
  if (lines.length <= max) return [...lines];
  const kept = lines.slice(0, max);
  return [...kept.slice(0, -1), ended(ctx, kept[max - 1], width)];
}
