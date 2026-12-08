import { ChatError } from '../types.js';
import type { Safe } from './blocks.js';
import { asObject, idList, objectIn, shortText } from './json.js';

const MAX_QUOTES = 8;

export type Quote = { at: number; author: string; text: string };
export type Moment = { quotes: Quote[]; why: string };
export type Award = { name: string; title: string; why: string };
export type Choice = {
  funniest?: Moment;
  deep?: Moment;
  drama?: Moment & { month: number };
  verdict?: { title: string; text: string };
  awards?: Award[];
};

/** Which chat a choice came from: its 2026 messages and when the first was sent. */
export type ChatPrint = { total: number; firstAt: number };
/** The choice as saved in ia.json, stamped with its chat. */
export type Saved = Choice & { chat: ChatPrint };

export type Context = {
  messages: readonly Safe[];
  /** The message numbers each section of the finalists shows. */
  sections: readonly (readonly number[])[];
  people: readonly string[];
  isGroup: boolean;
};

/** The ids that sit in one section: the one holding the first id, with the most of the others. */
function inOneSection(ids: readonly number[], sections: Context['sections']): number[] {
  const fits = sections
    .filter(section => section.includes(ids[0]))
    .map(section => ids.filter(id => section.includes(id)));
  return fits.sort((a, b) => b.length - a.length)[0] ?? [];
}

/** What was read for one section, and what was asked for but left out; no chat text in the notes. */
type Read<T> = { value?: T; notes: string[] };

const asked = (value: unknown): boolean => value !== undefined && value !== null;
const counted = (label: string, total: number): string[] => (total > 0 ? [`${label}: ${total}`] : []);

function moment(value: unknown, context: Context): Read<Moment> {
  const found = asObject(value);
  const shown = new Set(context.sections.flat());
  const requested: unknown[] = Array.isArray(found?.ids) ? found.ids : [];
  const listed = idList(requested, shown, Infinity);
  const together = inOneSection(listed, context.sections);
  const picked = together.slice(0, MAX_QUOTES);
  const notes = [
    ...counted('números que no se mostraron', new Set(requested).size - listed.length),
    ...counted('números de otra sección', listed.length - together.length),
    ...counted('números de sobra', together.length - picked.length),
  ];
  const ids = new Set(picked);
  const quotes = context.messages.filter(m => ids.has(m.id)).map(({ at, author, text }) => ({ at, author, text }));
  return found && quotes.length
    ? { value: { quotes, why: shortText(found.why, 140) }, notes }
    : { notes: [...notes, 'sin citas válidas'] };
}

/** The month comes from the first quote, never from the reply. */
function drama(value: unknown, context: Context): Read<NonNullable<Choice['drama']>> {
  const base = moment(value, context);
  if (!base.value) return { notes: base.notes };
  const month = new Date(base.value.quotes[0].at).getUTCMonth() + 1;
  const said = asObject(value)?.month;
  const notes = asked(said) && said !== month
    ? [...base.notes, `mes pedido, que sale del primer mensaje (${month})`]
    : base.notes;
  return { value: { ...base.value, month }, notes };
}

function verdict(value: unknown): Read<NonNullable<Choice['verdict']>> {
  const found = asObject(value);
  const title = shortText(found?.title, 40);
  const text = shortText(found?.text, 220);
  return title && text ? { value: { title, text }, notes: [] } : { notes: ['falta título o texto'] };
}

function awards(value: unknown, context: Context): Read<Award[]> {
  if (!context.isGroup) return { notes: ['solo hay premios en grupos'] };
  if (!Array.isArray(value)) return { notes: ['no es una lista'] };
  const given = new Map<string, Award>();
  const left = { unknown: 0, untitled: 0, repeated: 0 };
  for (const item of value) {
    const found = asObject(item);
    const name = context.people.find(p => p === found?.name);
    const title = shortText(found?.title, 40);
    if (!name) left.unknown++;
    else if (!title) left.untitled++;
    else if (given.has(name)) left.repeated++;
    else given.set(name, { name, title, why: shortText(found?.why, 100) });
  }
  const notes = [
    ...counted('nombres desconocidos', left.unknown),
    ...counted('premios sin título', left.untitled),
    ...counted('premios repetidos', left.repeated),
  ];
  return given.size ? { value: [...given.values()], notes } : { notes: [...notes, 'sin premios válidos'] };
}

/** How each section is named in what is said to the person. */
export const SECTION_LABELS = {
  funniest: 'lo chistoso', deep: 'lo profundo', drama: 'el drama', verdict: 'el veredicto', awards: 'los premios',
} as const satisfies Record<keyof Choice, string>;

export const NOTHING_USABLE = 'La respuesta de la IA no trae nada que se pueda usar.';

/** The choice that can be used, and what the reply asked for that was left out. */
export function readChoice(reply: string, context: Context): { choice: Choice; unused: string[] } {
  const raw = objectIn(reply) ?? {};
  const read = <T>(key: keyof Choice, parse: (value: unknown) => Read<T>): [string, Read<T>] =>
    [key, asked(raw[key]) ? parse(raw[key]) : { notes: [] }];
  const reads = [
    read('funniest', v => moment(v, context)),
    read('deep', v => moment(v, context)),
    read('drama', v => drama(v, context)),
    read('verdict', verdict),
    read('awards', v => awards(v, context)),
  ];
  return {
    choice: Object.fromEntries(reads.filter(([, r]) => r.value !== undefined).map(([key, r]) => [key, r.value])) as Choice,
    unused: reads
      .filter(([, r]) => r.notes.length > 0)
      .map(([key, r]) => `${SECTION_LABELS[key as keyof Choice]} (${r.notes.join(', ')})`),
  };
}

export const isEmpty = (choice: Choice): boolean => Object.keys(choice).length === 0;

export function parseChoice(reply: string, context: Context): Choice {
  const { choice } = readChoice(reply, context);
  if (isEmpty(choice)) throw new ChatError(NOTHING_USABLE);
  return choice;
}
