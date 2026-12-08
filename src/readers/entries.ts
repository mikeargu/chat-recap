export type Entry = {
  date: readonly [number, number, number];
  hour: number;
  minute: number;
  second: number;
  rest: string;
  /** The header as written, and the blank lines trimmed from "rest": enough to restore the text. */
  head: string;
  tail: string;
};

const HEAD =
  /^(\[?)(\d{1,4})([./-])(\d{1,2})\3(\d{1,4})(,?)\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap])\.?\s?m\.?)?(\]\s?|\s-\s)/i;

const clean = (line: string): string => line.replace(/\r$/, '').replace(/^[\u200E\u200F\uFEFF]+/, '');

const to24 = (hour: number, half: string | undefined): number =>
  half ? (hour % 12) + (half.toLowerCase() === 'p' ? 12 : 0) : hour;

export function isRealDay(year: number, month: number, day: number): boolean {
  const fullYear = year < 100 ? 2000 + year : year;
  return month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(fullYear, month, 0)).getUTCDate();
}

/** The entry a line starts, plus the header style it is written in; nothing for ordinary text. */
function readHead(line: string): { style: string; entry: Entry } | undefined {
  const head = HEAD.exec(line);
  if (!head) return undefined;
  const [whole, open, a, separator, b, c, comma, hour, minute, second = '0', half, close] = head;
  const date = [Number(a), Number(b), Number(c)] as const;
  const [first, middle, last] = date;
  const yearFirst = a.length === 4;
  const realDate = yearFirst
    ? isRealDay(first, middle, last)
    : isRealDay(last, middle, first) || isRealDay(last, first, middle);
  const realTime = Number(hour) <= 23 && Number(minute) <= 59 && Number(second) <= 59;
  const bracketed = open === '[';
  if (!realDate || !realTime || bracketed !== close.startsWith(']')) return undefined;
  return {
    style: [bracketed, comma, separator, yearFirst ? 'year-first' : c.length].join('|'),
    entry: {
      date,
      hour: to24(Number(hour), half),
      minute: Number(minute),
      second: Number(second),
      rest: line.slice(whole.length),
      head: whole,
      tail: '',
    },
  };
}

// A loop, because /\n+$/ takes quadratic time on long runs of blank lines.
function trimNewlines(text: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === '\n') end--;
  return text.slice(0, end);
}

export function splitEntries(text: string): Entry[] {
  const entries: Entry[] = [];
  let style: string | undefined;
  for (const raw of text.split('\n')) {
    const line = clean(raw);
    const head = readHead(line);
    // The first header fixes the style, so quoted or pasted lines in another one stay as text.
    if (head && (style ??= head.style) === head.style) {
      entries.push(head.entry);
    } else if (entries.length > 0) {
      const last = entries[entries.length - 1];
      entries[entries.length - 1] = { ...last, rest: `${last.rest}\n${line}` };
    }
  }
  return entries.map(e => {
    const rest = trimNewlines(e.rest);
    return { ...e, rest, tail: e.rest.slice(rest.length) };
  });
}

/**
 * Turns every entry that "keep" rejects back into text of the entry before it. One with no entry
 * before it is dropped.
 */
export function foldEntries(entries: readonly Entry[], keep: (entry: Entry) => boolean): Entry[] {
  const kept: Entry[] = [];
  for (const entry of entries) {
    if (keep(entry)) {
      kept.push(entry);
    } else if (kept.length > 0) {
      const last = kept[kept.length - 1];
      const rest = `${last.rest}${last.tail}\n${entry.head}${entry.rest}`;
      kept[kept.length - 1] = { ...last, rest, tail: entry.tail };
    }
  }
  return kept;
}
