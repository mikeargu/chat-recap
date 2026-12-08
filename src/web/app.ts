import { fill } from './card-text.js';
import { buildDeck } from './cards.js';
import { describeCard } from './describe.js';
import { nicknameRows, NO_EDITS, type Edits, type Payload } from './model.js';
import { createViewer, type Viewer } from './viewer.js';
import { ES } from './words.js';

/** Waits for a pause in typing, so the card does not start over on every key. */
const TYPING_PAUSE_MS = 250;
const MAX_NICKNAME = 40;

const page = ES.page;
const byId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = byId<HTMLCanvasElement>('card');

let payload: Payload;
let edits: Edits = NO_EDITS;

const say = (text: string): void => { byId('status').textContent = text; };

function sync(view: Viewer): void {
  const hidden = view.isCurrentHidden();
  const { index, isPlaying } = view.state;
  byId('progress').replaceChildren(...view.deck.map((_, i) =>
    Object.assign(document.createElement('i'), { className: i <= index ? 'on' : '' })));
  byId('play').textContent = isPlaying ? page.pause : page.play;
  byId<HTMLButtonElement>('download').disabled = hidden;
  byId<HTMLButtonElement>('remove').disabled = view.deck.length <= 1;
  byId('restore').hidden = edits.removed.length === 0;
  canvas.setAttribute('aria-label', describeCard(view.current(), hidden, ES.chrome.hiddenText));
  say(fill(page.position, { n: String(index + 1), total: String(view.deck.length) }) + (hidden ? ` · ${page.revealFirst}` : ''));
}

const viewer = createViewer({ canvas, chrome: () => ES.chrome, onChange: sync });

/** Builds the cards again after an edit, staying on the same card if it is still there. */
function change(next: Edits): void {
  const id = viewer.current().id;
  const deck = buildDeck(payload, next);
  if (deck.length === 0) return;
  edits = next;
  viewer.update(deck);
  const index = deck.findIndex(c => c.id === id);
  if (index >= 0 && index !== viewer.state.index) viewer.act({ type: 'goto', index });
}

/** The card that was shown goes; the one after it takes its place. */
function removeCurrent(): void {
  if (viewer.deck.length <= 1) return;
  change({ ...edits, removed: [...edits.removed, viewer.current().id] });
}

async function download(): Promise<void> {
  try {
    const { result, name } = await viewer.save(true);
    if (result === 'saved') say(fill(page.saved, { name }));
    if (result === 'shared') say(page.shared);
    if (result === 'hidden') say(page.revealFirst);
    if (result === 'failed') say(page.saveFailed);
  } catch (error) {
    console.error(error);
    say(page.saveFailed);
  }
}

/**
 * Names come from the chat, so the row is built as text and never as HTML. It is keyed by the
 * real name but shows only the safe one: an unsaved contact's name is their phone number.
 */
function nicknameRow({ real, label }: { real: string; label: string }): HTMLElement {
  const name = Object.assign(document.createElement('span'), { textContent: label, title: label });
  const value = Object.hasOwn(edits.nicknames, real) ? edits.nicknames[real] : '';
  const input = Object.assign(document.createElement('input'), {
    type: 'text', value, placeholder: label, maxLength: MAX_NICKNAME, autocomplete: 'off', spellcheck: false,
  });
  input.setAttribute('aria-label', fill(page.nicknameFor, { name: label }));
  let timer = 0;
  input.oninput = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => change({ ...edits, nicknames: { ...edits.nicknames, [real]: input.value } }), TYPING_PAUSE_MS);
  };
  const row = document.createElement('label');
  row.append(name, input);
  return row;
}

function bindControls(): void {
  byId('back').onclick = () => viewer.act({ type: 'back' });
  byId('next').onclick = () => viewer.act({ type: 'next' });
  byId('play').onclick = () => viewer.act({ type: 'toggle' });
  byId('download').onclick = () => void download();
  byId('remove').onclick = removeCurrent;
  byId('restore').onclick = () => change({ ...edits, removed: [] });
  canvas.onclick = viewer.advance;
  addEventListener('keydown', event => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === 'ArrowRight') viewer.act({ type: 'next' });
    if (event.key === 'ArrowLeft') viewer.act({ type: 'back' });
    if ((event.key === 'Enter' || event.key === ' ') && event.target === canvas) {
      event.preventDefault();
      viewer.advance();
    }
  });
  for (const id of ['back', 'play', 'next']) byId<HTMLButtonElement>(id).disabled = false;
}

function showNote(note: string | null): void {
  const box = byId('note');
  box.textContent = note ?? '';
  box.hidden = !note;
}

async function main(): Promise<void> {
  for (const element of document.querySelectorAll<HTMLElement>('[data-text]')) {
    const text = page[element.dataset.text ?? ''];
    if (text) element.textContent = text;
  }
  const response = await fetch('data');
  if (!response.ok) throw new Error(`data request failed: ${response.status}`);
  payload = await response.json() as Payload;
  showNote(payload.note);
  const deck = buildDeck(payload, edits);
  if (deck.length === 0) {
    say(page.empty);
    return;
  }
  byId('nicknames').replaceChildren(...nicknameRows(payload).map(nicknameRow));
  bindControls();
  viewer.open(deck);
}

main().catch((error: unknown) => {
  console.error(error);
  say(page.loadFailed);
});
