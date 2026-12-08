export const MARK = '[tachado]';

/** Everything some program treats as a new line; each becomes "\n" so no message can fake one. */
const LINE_BREAKS = /\r\n?|[\v\f\x1C-\x1E\x85\u2028\u2029]/g;
/** Marks stacked without end make Unicode normalization quadratic. */
const MARK_PILE = /(\p{M}{8})\p{M}+/gu;
/** Direction marks and zero-width characters. The emoji joiner U+200D is handled apart. */
const INVISIBLE = /(?!\u200D)[\p{Cf}\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u3164\u{E0100}-\u{E01EF}]/gu;
/** A joiner next to plain text joins no emoji; it only splits a number or a word. */
const STRAY_JOINER = /(?<=[\n\x20-\x7E])\u200D|\u200D(?=[\n\x20-\x7E])/g;

/** The same text written one way, so that a rule cannot be dodged by how it was typed. */
export const normalize = (text: string): string =>
  text
    .replace(LINE_BREAKS, '\n')
    .replace(MARK_PILE, '$1')
    .normalize('NFKC')
    // Accents that did not merge with their letter.
    .replace(/[\u0300-\u036F]/g, '')
    .replace(INVISIBLE, '')
    // Keycap emoji digits.
    .replace(/(?<=\d)[\uFE00-\uFE0F\u20E3]+/g, '')
    .replace(/[^\P{Cc}\n]|[\p{Zs}\u2800]/gu, ' ')
    .replace(/[\p{Pd}\u2212]/gu, '-')
    .replace(/\u200D{2,}/g, '\u200D')
    .replace(STRAY_JOINER, '');

/** Accent-free copy of the same length, so a match position also points into the original. */
export const fold = (text: string): string =>
  text.replace(/[^\x00-\x7F]/g, character => character.normalize('NFD')[0]);
