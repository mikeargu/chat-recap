import { clipWipe, drawCard, H, W } from './draw.js';
import { ease } from './layouts.js';
import type { Card, Chrome } from './model.js';
import { isHidden, shouldAdvance, start, step, type Action, type State } from './player.js';

const ANIM_MS = 1400;
const WIPE_MS = 600;

export type SaveResult = 'saved' | 'shared' | 'failed' | 'hidden';

export interface ViewerOptions {
  canvas: HTMLCanvasElement;
  /** Read on every frame, so the language can change. */
  chrome: () => Chrome;
  /** Called after every change, so the page can update its buttons and text. */
  onChange: (viewer: Viewer) => void;
}

export interface Viewer {
  readonly state: State;
  readonly deck: readonly Card[];
  current: () => Card;
  isCurrentHidden: () => boolean;
  /** Shows a set of cards from the first one. */
  open: (deck: readonly Card[]) => void;
  /** Replaces the cards but keeps the position, for example after an edit. */
  update: (deck: readonly Card[]) => void;
  close: () => void;
  act: (action: Action) => void;
  /** A tap on the card: reveal it if it is hidden, otherwise move on. */
  advance: () => void;
  save: (canShare: boolean) => Promise<{ result: SaveResult; name: string }>;
}

const makeCanvas = (): HTMLCanvasElement => Object.assign(document.createElement('canvas'), { width: W, height: H });

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Phones get the share menu, to save to photos or post. Returns false where there is none. */
async function share(blob: Blob, name: string): Promise<SaveResult | false> {
  const files = [new File([blob], name, { type: 'image/png' })];
  if (!matchMedia('(pointer: coarse)').matches || !navigator.canShare?.({ files })) return false;
  try {
    await navigator.share({ files });
    return 'shared';
  } catch (error) {
    // Closing the share menu is not an error.
    if ((error as Error).name === 'AbortError') return 'shared';
    console.error(error);
    return 'failed';
  }
}

export function createViewer({ canvas, chrome, onChange }: ViewerOptions): Viewer {
  const screen = canvas.getContext('2d')!;
  const previous = makeCanvas();
  const incoming = makeCanvas();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let deck: readonly Card[] = [];
  let state = start(!reducedMotion);
  let startedAt = 0;
  let pending = 0;

  const current = (): Card => deck[state.index];
  const isCurrentHidden = (): boolean => isHidden(current(), state);
  const draw = (target: HTMLCanvasElement, card: Card, t: number, hidden: boolean): void =>
    drawCard(target.getContext('2d')!, card, state.index, t, hidden, chrome());

  /** Moving to another card or revealing one restarts the animation. */
  function act(action: Action): void {
    if (action.type === 'toggle') startedAt = performance.now() - ANIM_MS;
    else if (action.type !== 'pause') {
      previous.getContext('2d')!.drawImage(canvas, 0, 0);
      startedAt = performance.now();
    }
    state = step(state, action, deck.length);
    onChange(viewer);
  }

  function frame(now: number): void {
    if (deck.length === 0) return;
    const elapsed = reducedMotion ? ANIM_MS : Math.max(now - startedAt, 0);
    const card = current();
    draw(incoming, card, Math.min(elapsed / ANIM_MS, 1), isCurrentHidden());
    const wipe = reducedMotion ? 1 : ease(elapsed / WIPE_MS);
    screen.save();
    if (wipe < 1) {
      screen.drawImage(previous, 0, 0);
      clipWipe(screen, wipe);
    }
    screen.drawImage(incoming, 0, 0);
    screen.restore();
    if (shouldAdvance(card, state, elapsed, deck.length)) act({ type: 'next' });
    pending = requestAnimationFrame(frame);
  }

  async function save(canShare: boolean): Promise<{ result: SaveResult; name: string }> {
    const card = current();
    const name = `chat-recap-${card.id}.png`;
    if (isCurrentHidden()) return { result: 'hidden', name };
    act({ type: 'pause' });
    const out = makeCanvas();
    draw(out, card, 1, false);
    const blob = await new Promise<Blob | null>(resolve => out.toBlob(resolve, 'image/png'));
    if (!blob) return { result: 'failed', name };
    const shared = canShare ? await share(blob, name) : false;
    if (shared) return { result: shared, name };
    download(blob, name);
    return { result: 'saved', name };
  }

  const viewer: Viewer = {
    get state() { return state; },
    get deck() { return deck; },
    current,
    isCurrentHidden,
    open(next) {
      cancelAnimationFrame(pending);
      deck = next;
      state = start(!reducedMotion);
      startedAt = performance.now();
      onChange(viewer);
      pending = requestAnimationFrame(frame);
    },
    update(next) {
      deck = next;
      act({ type: 'clamp' });
    },
    close() {
      cancelAnimationFrame(pending);
      deck = [];
    },
    act,
    advance: () => act(isCurrentHidden() ? { type: 'reveal', id: current().id } : { type: 'next' }),
    save,
  };
  return viewer;
}
