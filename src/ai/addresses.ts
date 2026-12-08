/** Emails and site addresses. Every repetition is bounded or starts only at a word start. */
import { MARK } from './text.js';

const SPACE = '[ \\n]{0,3}';
const ATOM = '[\\p{L}\\p{N}_%+-]{1,64}';
const START = '(?<![\\p{L}\\p{N}_%+-])';
const inBrackets = (words: string): string => `[\\[({] ?(?:${words}) ?[\\])}]`;
// A separator never shares characters with an ATOM: spelled words must stand apart. If they
// could be glued to a word, one long token could be split in millions of ways.
const apart = (words: string): string => `[ \\n]{1,3}(?:${words})[ \\n]{1,3}`;
const sign = (pattern: string): string => `${SPACE}(?:${pattern})${SPACE}`;
const DOT = `(?:${sign(`\\.|${inBrackets('dot|punto')}`)}|${apart('punto|dot')})`;
const AT_WORD = `(?:${sign(inBrackets('at|arroba'))}|${apart('arroba')})`;
const NEXT_ATOM = `(?:${DOT}${ATOM})`;
const NAME = `${ATOM}${NEXT_ATOM}{0,5}`;
const PROVIDER = '(?:gmail|hotmail|outlook|yahoo|icloud|protonmail|proton|prodigy)(?!\\p{L})';

const EMAILS: readonly RegExp[] = [
  // Written normally: anything around an "@", with or without an ending.
  /(?<![^\s<>(),;])[^\s@<>(),;]+@[^\s@<>(),;]+/g,
  new RegExp(`${START}${NAME}${AT_WORD}${NAME}`, 'giu'),
  // A spaced "@" needs an ending or a known provider, so "te veo @ las 5" stays.
  new RegExp(`${START}${NAME}${SPACE}@${SPACE}(?:${ATOM}${NEXT_ATOM}{1,5}|${PROVIDER})`, 'giu'),
  new RegExp(`${START}${NAME}${apart('at|en')}${PROVIDER}${NEXT_ATOM}`, 'giu'),
  new RegExp(
    `(?<![\\p{L}\\p{N}._])(?=[\\p{L}\\p{N}]{0,64}[._\\d])[\\p{L}\\p{N}._]{1,64} en ${PROVIDER}`,
    'giu',
  ),
];

const URL = /\b(?:https?:\/\/|www\.)\S+/gi;
const SPOKEN_SITE = new RegExp(
  `${START}${ATOM}${NEXT_ATOM}{0,4}?${apart('punto|dot')}(?:com|net|org|mx)(?!\\p{L})`,
  'giu',
);
const HOST =
  /(?<![\p{L}\p{N}_-])(?<![\p{L}\p{N}_-]\.)([\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+)(?::\d+)?([/?#]\S*)?/gu;
const ENDINGS = new Set(
  'com net org io dev app ai mx ly gg be shop info xyz tv us co link page site online store'.split(' '),
);

/** Known endings count anywhere after the first label; any ending counts when a path follows. */
function isSite(host: string, tail = ''): boolean {
  const labels = host.toLowerCase().split('.').slice(1);
  return labels.some(label => ENDINGS.has(label)) ||
    (tail.startsWith('/') && /^[a-z]{2,24}$/.test(labels[labels.length - 1]));
}

export function crossAddresses(text: string): string {
  const withoutLinks = text.replace(URL, MARK);
  const withoutEmails = EMAILS.reduce((result, pattern) => result.replace(pattern, MARK), withoutLinks);
  return withoutEmails
    .replace(SPOKEN_SITE, MARK)
    .replace(HOST, (whole: string, host: string, tail?: string) => (isSite(host, tail) ? MARK : whole));
}
