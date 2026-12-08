import type { GroupEvent, Message } from '../types.js';
import { OWNER } from '../web/model.js';
import {
  ATTACHED, ATTACHED_LAST, DELETED, DOCUMENT_LINE, EDITED, EVENTS, FILE_KINDS,
  NOTICES, OMITTED, RENAME, SPLIT_NOTICE, VIEW_ONCE,
} from './patterns.js';

export type Content = Pick<Message, 'author' | 'kind' | 'text' | 'event'>;

/** Real notices are short; the event patterns turn quadratic on very long lines. */
const MAX_NOTICE_LENGTH = 5000;
// A name with nothing after it is a message whose content the export left empty.
const AUTHORED = /^([^:\n]{1,120}?):(?:\s([\s\S]*))?$/;
// iPhone writes notices under the group's name, which may itself hold ": ", and marks them with U+200E.
const MARKED = /^[^\n]{1,120}?:\s\u200E/;
const SELF = /^(saliste|you)$/i;

// Exports put non-breaking spaces inside the app's own wording. Patterns run on this copy,
// which has the same length, so a match position also points into the original text.
const spaced = (text: string): string => text.replace(/[\u00A0\u202F]/g, ' ');

const unmarked = (text: string): string => text.replace(/[\u200E\u200F]/g, '').trim();

/** A name without direction marks or the "~" shown before people who are not saved contacts. */
const person = (name: string): string =>
  unmarked(name.replace(/[\u202A\u202C]/g, '')).replace(/^~[ \u00A0\u202F]/, '');

export const isMarked = (rest: string): boolean => MARKED.test(rest);

const isRename = (plain: string): boolean => plain.length <= MAX_NOTICE_LENGTH && RENAME.test(plain);

const isNotice = (plain: string): boolean => NOTICES.some(pattern => pattern.test(plain));

function groupEvent(text: string): GroupEvent | undefined {
  if (text.length > MAX_NOTICE_LENGTH) return undefined;
  const plain = spaced(text);
  const who = (span: [number, number]): string => {
    const name = person(text.slice(...span));
    return SELF.test(name) ? OWNER : name;
  };
  const rename = RENAME.exec(plain)?.indices;
  if (rename) return { type: 'rename', who: who(rename[1]!), name: text.slice(...rename[2]!) };
  // "removed the group icon" is a notice, not the removal of a person.
  if (isNotice(plain)) return undefined;
  for (const [type, pattern] of EVENTS) {
    const span = pattern.exec(plain)?.indices?.slice(1).find(Boolean);
    if (span) return { type, who: who(span) };
  }
  return undefined;
}

const system = (text: string): Content => {
  const event = groupEvent(text);
  return { author: null, kind: 'system', text, ...(event ? { event } : {}) };
};

function markedNotice(rest: string): string | undefined {
  const head = MARKED.exec(rest);
  if (!head) return undefined;
  const text = unmarked(rest.slice(head[0].length));
  if (VIEW_ONCE.test(spaced(text))) return undefined;
  return isNotice(spaced(text)) || groupEvent(text) ? text : undefined;
}

function withoutEdited(text: string): string {
  const found = EDITED.exec(spaced(text));
  return found ? text.slice(0, found.index).trimEnd() : text;
}

/** The media kind when a caption is followed by a marked "omitted". */
function captioned(body: string): Pick<Content, 'kind' | 'text'> | undefined {
  const mark = body.lastIndexOf('\u200E');
  if (mark < 0) return undefined;
  const tail = spaced(unmarked(body.slice(mark)));
  const found = OMITTED.find(([, pattern]) => pattern.test(tail));
  const caption = unmarked(body.slice(0, mark));
  return found && caption ? { kind: found[0], text: caption } : undefined;
}

function readBody(body: string): Pick<Content, 'kind' | 'text'> {
  const text = withoutEdited(unmarked(body));
  const plain = spaced(text);
  if (!text) return { kind: 'media', text: '' };
  if (DELETED.test(plain)) return { kind: 'deleted', text: '' };
  const omitted = OMITTED.find(([, pattern]) => pattern.test(plain));
  if (omitted) return { kind: omitted[0], text: '' };
  if (DOCUMENT_LINE.test(spaced(body.trimEnd()))) return { kind: 'media', text: '' };
  const withCaption = captioned(body.trimEnd());
  if (withCaption) return withCaption;
  const attached = ATTACHED.exec(plain) ?? ATTACHED_LAST.exec(plain);
  if (!attached) return { kind: 'text', text };
  const file = attached.slice(1).find(Boolean) ?? '';
  const kind = FILE_KINDS.find(([, pattern]) => pattern.test(file))?.[0] ?? 'media';
  const caption = text.slice(0, attached.index) + text.slice(attached.index + attached[0].length);
  return { kind, text: caption.trim() };
}

export function classify(rest: string): Content {
  const plainRest = unmarked(rest);
  if (isRename(spaced(plainRest))) return system(plainRest);
  const notice = markedNotice(rest);
  if (notice !== undefined) return system(notice);
  const authored = AUTHORED.exec(rest);
  if (!authored) return system(plainRest);
  const [, author, body = ''] = authored;
  if (SPLIT_NOTICE.test(spaced(unmarked(author)))) return system(plainRest);
  return { author: person(author), ...readBody(body) };
}
