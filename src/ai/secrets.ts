/** Secrets that are only known by what is said around them. All patterns run on folded text. */
import { fold, MARK } from './text.js';

/** Nothing after these words can be trusted, whatever connects them. */
const SURE =
  /(?<![a-z])(?:contrasen(?!tid)[a-z]*|password[a-z]*|(?:passwd|pwd|psw|nips?|bearer)(?![a-z])|(?:api|access)[ _-]?keys?)/i;
/** These words also have everyday meanings, so something else has to point to a secret. */
const MAYBE =
  /(?<![a-z])(?:claves?|pins?|tokens?|codigos?|codes?|combinacion|pass|(?:la|mi|tu|su) contra)(?![a-z])/gi;
const WIFI_LABEL = /(?<![a-z])wi-?fi(?= ?[:=])/i;
const PLACES = /(?<![a-z])(?:wi-?fi|puertas?|tarjetas?|cuentas?|banco|accesos?|cajas?)(?![a-z])/i;
const CONNECTOR = /(?<![a-z])(?:es|is|son|era|sera|seria)(?![a-z])|->| - /gi;
/** "el pass es" and "la contra es" are passwords even with no place named. */
const SHORT_FOR_PASSWORD = /(?:pass|contra)$/i;
const DIRECT_CONNECTOR = /^[ \n]{0,3}(?:(?:es|is|era|seria)(?![a-z])|->)/i;
const NEARBY = 40;
const WORTH_HIDING = /[^\s?!.,]/;

const CODE_WORD = /(?<![a-z])(?:codigos?|codes?|otp|verificacion|verification|digitos)(?![a-z])/i;
const PASSWORD_TALK =
  /(?<![a-z])(?:contrasen(?!tid)|passw|pwd|psw|nips?(?![a-z])|(?:la|mi|tu|su) contra(?![a-z])|(?:clave|contra|pass|codigo)s? (?:(?:de|del|de la|para) )?(?:el )?(?:wi-?fi|internet|red(?![a-z])))/i;

const endOf = (found: RegExpExecArray | null): number =>
  found ? found.index + found[0].length : Infinity;

/** Where the first ambiguous word that reads like a secret ends. */
function maybeEnd(plain: string): number {
  const namesPlace = PLACES.test(plain);
  const lastConnector = [...plain.matchAll(CONNECTOR)].at(-1)?.index ?? -1;
  for (const found of plain.matchAll(MAYBE)) {
    const end = found.index + found[0].length;
    const near = plain.slice(end, end + NEARBY);
    const isSecret =
      /[:=\d]/.test(near) ||
      (namesPlace && lastConnector >= end) ||
      (SHORT_FOR_PASSWORD.test(found[0]) && DIRECT_CONNECTOR.test(near));
    if (isSecret) return end;
  }
  return Infinity;
}

/** Crosses out the rest of the message from the first word that announces a secret. */
export function crossAnnounced(text: string): string {
  const plain = fold(text);
  const end = Math.min(endOf(SURE.exec(plain)), maybeEnd(plain), endOf(WIFI_LABEL.exec(plain)));
  if (end === Infinity || !WORTH_HIDING.test(text.slice(end))) return text;
  const kept = text.slice(0, end);
  const wordStart = Math.max(kept.lastIndexOf(' '), kept.lastIndexOf('\n')) + 1;
  // A word inside an address goes whole, or half the address would stay.
  return /[./@]/.test(kept.slice(wordStart)) ? `${kept.slice(0, wordStart)}${MARK}` : `${kept} ${MARK}`;
}

export const talksAboutCodes = (text: string): boolean => CODE_WORD.test(fold(text));

export const talksAboutPasswords = (text: string): boolean => PASSWORD_TALK.test(fold(text));

/** For messages about codes: every group of three or more digits goes. */
export const crossDigitGroups = (text: string): string =>
  text.replace(/\d(?:[ .\n-]?\d){2,}/g, MARK);
