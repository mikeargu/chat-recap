/** Phones, cards and other numbers, on normalized text. */
import { MARK } from './text.js';

const CARD_EXTRA = /(\b(?:cvv2?|cvc2?|terminaci[oó]n|termina(?:da)? en)(?![a-zñ])\D{0,12})\d{2,}/gi;
/** The shape of the codes WhatsApp sends. */
const SIX_DIGIT_CODE = /(?<![\d-])\d{3}-\d{3}(?![\d-])/g;
/** Eight digits or more with only punctuation or spacing between them. */
const LONG_NUMBER = /[+(]{0,2}\d(?:[ \n().\-/\\,_|·•*+]*\d){7,}/g;

const DAY = '(?:0?[1-9]|[12]\\d|3[01])';
const MONTH = '(?:0?[1-9]|1[0-2])';
const FULL_YEAR = '(?:19|20)\\d\\d';
const DATE = `(?:${['\\.', '/', '-']
  .flatMap(s => [`${DAY}${s}${MONTH}${s}${FULL_YEAR}`, `${FULL_YEAR}${s}${MONTH}${s}${DAY}`])
  .join('|')})`;
const ONLY_DATES = new RegExp(`^${DATE}(?:[ \\n,()-]{1,5}${DATE})*$`);
const AMOUNT = /^\d{1,3}(?:,\d{3})+(?:\.\d\d?)?$/;

/** Whether a long run of digits is really dates (perhaps with their times) or a price. */
function isHarmless(found: string, before: string, after: string): boolean {
  if (/\$ ?$/.test(before) && AMOUNT.test(found)) return true;
  let core = found.replace(/^\(/, '');
  // Minutes left over from a time just before, and the hour of a time just after.
  if (/\d:$/.test(before)) core = core.replace(/^\d\d[ \n,()-]*/, '');
  if (/^:\d\d/.test(after)) core = core.replace(/(?<![ \n,])[ \n,]+(?:[01]?\d|2[0-3])$/, '');
  return ONLY_DATES.test(core);
}

export const crossNumbers = (text: string): string =>
  text
    .replace(CARD_EXTRA, `$1${MARK}`)
    .replace(SIX_DIGIT_CODE, MARK)
    .replace(LONG_NUMBER, (found: string, offset: number, whole: string) => {
      const end = offset + found.length;
      const before = whole.slice(Math.max(0, offset - 2), offset);
      return isHarmless(found, before, whole.slice(end, end + 3)) ? found : MARK;
    });
