import type { Group } from '../stats/group.js';
import { clip, MAX_BARS, MAX_LABEL, MAX_LIST, renamed, who, worded } from './card-text.js';
import type { Builder } from './cards.js';
import { num } from './format.js';
import { nameOf, OWNER, type Names } from './model.js';

export const loudest: Builder = ({ recap }, naming) => {
  if (!recap.group || recap.people.length === 0) return null;
  const ranked = [...recap.people].sort((a, b) => b.messages - a.messages);
  const quietest = recap.group.quietest ?? ranked[ranked.length - 1].name;
  return worded('loudest', {
    type: 'bars', unit: 'mensajes', items: ranked.slice(0, MAX_BARS).map(p => [who(naming, p.name), p.messages]),
  }, { a: who(naming, quietest) });
};

/** A card that only names one person; absent when nobody earned it. */
const named = (id: 'killer' | 'reviver' | 'ignored' | 'owl'): Builder => ({ recap }, naming) => {
  const name = recap.group?.[id];
  return name ? worded(id, { type: 'title', title: [who(naming, name)] }) : null;
};

export const killer = named('killer');
export const reviver = named('reviver');
export const ignored = named('ignored');
export const owl = named('owl');

export const duo: Builder = ({ recap }, naming) => {
  const found = recap.group?.duo;
  if (!found) return null;
  const [a, b] = found.people.map(name => who(naming, name));
  return worded('duo', { type: 'title', title: [a, 'y', b] }, { n: num(found.times) });
};

/** The owner's own notices say "Saliste" in the chat, and so they stay on the card. */
const OWN_MOVES: Partial<Record<Group['door'][number]['type'], string>> = {
  leave: 'Saliste', join: 'Entraste', remove: 'Te sacaron',
};

function moved(naming: Names, event: Group['door'][number]): string | null {
  if (event.who === OWNER) return OWN_MOVES[event.type] ?? null;
  const name = who(naming, event.who);
  if (event.type === 'leave') return `${name} salió`;
  if (event.type === 'join') return `${name} entró`;
  if (event.type === 'remove') return `A ${name} lo sacaron`;
  return null;
}

export const door: Builder = ({ recap }, naming) => {
  const items = (recap.group?.door ?? [])
    .map(event => moved(naming, event))
    .filter((text): text is string => text !== null)
    .slice(0, MAX_LIST)
    .map(text => clip(text, MAX_LABEL));
  return items.length ? worded('door', { type: 'list', items }) : null;
};

export const names: Builder = ({ recap }) => {
  const items = (recap.group?.names ?? []).slice(0, MAX_LIST).map(name => clip(name, MAX_LABEL));
  return items.length ? worded('names', { type: 'list', items }) : null;
};

export const awards: Builder = ({ ai }, naming) => {
  const items = (ai?.awards ?? [])
    .slice(0, MAX_LIST)
    .map(award => ({ name: nameOf(naming, award.name), title: renamed(naming, award.title) }));
  return items.length ? worded('awards', { type: 'awards', items }) : null;
};
