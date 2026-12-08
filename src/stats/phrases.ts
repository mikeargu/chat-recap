/** Lowercase, without accents and with plain spaces, so one pattern matches every spelling. */
export const plain = (text: string): string =>
  text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[  ]/g, ' ');

const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;

/** What laughs and phrases are searched in: the plain text without its links. */
export const searchable = (text: string): string => plain(text.replace(LINK, ' '));

const either = (...parts: readonly RegExp[]): RegExp => new RegExp(`(?:${parts.map(p => p.source).join('|')})`);
const sequence = (...parts: readonly RegExp[]): RegExp => new RegExp(parts.map(p => p.source).join(''));

// Plans: meeting up as friends. "Salir" alone is usually about leaving, so it needs a social ending.
const PLAN_OPENER = /(?<!\bno )\b(?:hay que|tenemos que|deberiamos) /;
const MEET = /(?:vernos|juntarnos)\b/;
const SOCIAL_TAIL = /\s+(?:un dia|algun dia|junt[oa]s|pronto|a (?:tomar|cenar|comer) algo)\b/;
const SENTENCE_END = /(?=\s*[.!?…\n]|[^a-z0-9]*$)/;
const GO_OUT = sequence(/salir\b/, either(SOCIAL_TAIL, SENTENCE_END));
const SEE_WHEN = /\ba ver cuando (?:nos vemos|nos juntamos)\b/;
const PLANS = either(sequence(PLAN_OPENER, either(MEET, GO_OUT)), SEE_WHEN);

// Love: "te quiero" followed by an infinitive is a request ("te quiero preguntar"), not affection.
const AFFECTION = /(?<!\bno )\b(?:te|los|las) (?:quiero+|amo+|adoro+)\b/;
const NO_INFINITIVE =
  /(?!\s+(?!(?:mujer|super)\b)[a-z]*(?:ar|er|ir)(?:me|te|se|nos|le|les|lo|los|la|las){0,2}\b)/;
const SHORT_AFFECTION = /\bt[kq]m+\b/;
const LOVE = either(sequence(AFFECTION, NO_INFINITIVE), SHORT_AFFECTION);

// Apologies: "disculpa" and "perdona" mostly open a question, so only the forms with "me" count.
const NOT_REFUSED = /(?<!\bno (?:te |le |les )?(?:pido|voy a pedir|pienso pedir) )/;
// "¿Perdón?" asks to repeat something.
const PARDON = /(?<!¿ ?)\bperdon(?:ame)?\b(?!\s*\?)/;
// "Lo siento" must stand alone: "lo siento mucho por tu abuelo" is sympathy, not an apology.
const I_AM_SORRY = /(?<!\bno )\blo siento(?: mucho| muchisimo| tanto| de verdad)?(?=\s*[.,;!…\n]|[^a-z0-9]*$)/;
const SORRY = either(sequence(NOT_REFUSED, PARDON), /\bdisculpame\b/, I_AM_SORRY, /\bsorry\b/);

// Gossip: "mi ex jefe" and the like are not about a former partner.
const NOT_A_PARTNER =
  /jef[ea]|companer[oa]|maestr[oa]|profe(?:sor[ae]?)?|escuela|trabajo|chamba|colegio|prepa|secundaria|primaria|universidad|uni|empresa|oficina|roomie|vecin[oa]|soci[oa]|patrona?|alumn[oa]|entrenadora?/;
const EX = new RegExp(`\\bmi ex\\b(?![\\s-]*(?:${NOT_A_PARTNER.source})s?\\b)`);
const NEWS = /\bno sabes lo que (?:paso|me paso|me entere|me contaron|hizo)\b/;
const SECRET = /\bte tengo que contar\b|\bno (?:le )?(?:digas|cuentes) (?:nada )?a nadie\b|\bchisme\b/;
const GOSSIP = either(SECRET, EX, NEWS);

export const PHRASES = {
  love: LOVE,
  miss: /\b(?:te|los|las) extran(?:o+|e+|amos)\b|\bme haces falta\b/,
  sorry: SORRY,
  plans: PLANS,
  gossip: GOSSIP,
  curses:
    /\b(?:pinches?|chinga|chingad[ao]s?|chingaderas?|chingon(?:a|es|as)?|no mames|pendej[oa]s?|pendejadas?|cabron(?:a|es)?|put[ao]s?|mierda|verga|carajo|joder)\b/,
} as const;

export type Phrase = keyof typeof PHRASES;

const SPACED_JA = /\bja(?: ja)+\b/;
// Letters mashed around two or more "j", such as "jajsjaj". "Hajj" is a pilgrimage.
const MASHED_JA = /\b(?!hajj\b)(?=[asdkh]*j[asdkh]*j)[jasdkh]{4,}\b/;
const LONG_JA = /\bja{3,}\b/;
const OTHER_LAUGHS = /\b(?:ha){2,}h?\b|\b(?:je){2,}j?\b|\blol\b|\blmao\b|\bx+d+\b/;
const LAUGH = new RegExp(either(SPACED_JA, MASHED_JA, LONG_JA, OTHER_LAUGHS).source, 'g');
const LAUGH_EMOJI = /😂|🤣/u;
const MAX_LAUGH_LENGTH = 30;
const FLAG = /\p{Regional_Indicator}{2}/u;
const KEYCAP = /[0-9#*]\uFE0F?\u20E3/u;
// A pictograph with its variation selector, skin tone and zero-width-joined parts. The signs for
// copyright, registered and trademark are ordinary text unless U+FE0F asks for the emoji.
const PICTOGRAPH =
  /(?![\u00A9\u00AE\u2122](?!\uFE0F))\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*/u;
const EMOJI = new RegExp([FLAG, KEYCAP, PICTOGRAPH].map(p => p.source).join('|'), 'gu');

export const longestLaugh = (text: string): string | null =>
  (searchable(text).match(LAUGH) ?? [])
    .reduce<string | null>((best, laugh) => (laugh.length > (best?.length ?? 0) ? laugh : best), null)
    ?.slice(0, MAX_LAUGH_LENGTH) ?? null;

export const isLaugh = (text: string): boolean => LAUGH_EMOJI.test(text) || longestLaugh(text) !== null;

export const emojisIn = (text: string): string[] => text.match(EMOJI) ?? [];

// Text the app writes into a message by itself. Each pattern must match the whole message.
const CALL_NAME = /^(?:(?:llamada|videollamada)(?: de (?:voz|video))?(?: grupal)?|(?:group )?(?:voice |video )?call)/;
const CALL_RESULT = /[.,] ?(?:\d+ ?(?:h|hr|hrs|min|mins|s|seg|sec|secs)\b[^\n]{0,40}|sin respuesta|no answer)\.?$/;
const CALL_LINE = sequence(CALL_NAME, CALL_RESULT);
const MAP_HOST =
  /(?:maps\.google\.com|(?:www\.)?google\.com(?:\.mx)?\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.apple\.com)/;
const LABELLED_LOCATION = /^(?:ubicacion|location): ?https?:\/\/\S+$/;
const BARE_MAP_LINK = new RegExp(`^https?://${MAP_HOST.source}\\S*$`);
// Case matters here: a person may well type "Encuesta: ¿quién va?".
const POLL_BLOCK = /^(?:ENCUESTA|POLL):/;

export function isAppText(text: string): boolean {
  const line = plain(text).trim();
  return (
    text === 'null' ||
    POLL_BLOCK.test(text) ||
    [CALL_LINE, LABELLED_LOCATION, BARE_MAP_LINK].some(pattern => pattern.test(line))
  );
}
