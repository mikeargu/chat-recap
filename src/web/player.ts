export const HOLD_MS = 4200;

export interface State { index: number; isPlaying: boolean; revealed: ReadonlySet<string> }
export type Action =
  | { type: 'next' } | { type: 'back' } | { type: 'clamp' }
  | { type: 'toggle' } | { type: 'pause' } | { type: 'reveal'; id: string }
  | { type: 'goto'; index: number };

interface Hideable { id: string; isPrivate: boolean }

export const start = (isPlaying: boolean): State => ({ index: 0, isPlaying, revealed: new Set() });

const wrapTo = (index: number, count: number): number => (index + count) % count;

export function step(state: State, action: Action, count: number): State {
  switch (action.type) {
    case 'next': return { ...state, index: wrapTo(state.index + 1, count) };
    case 'back': return { ...state, index: wrapTo(state.index - 1, count) };
    case 'clamp': return { ...state, index: Math.min(state.index, count - 1) };
    case 'goto': return { ...state, index: Math.min(Math.max(action.index, 0), count - 1) };
    case 'toggle': return { ...state, isPlaying: !state.isPlaying };
    case 'pause': return { ...state, isPlaying: false };
    case 'reveal': return { ...state, revealed: new Set([...state.revealed, action.id]) };
  }
}

export const isHidden = (card: Hideable, state: State): boolean => card.isPrivate && !state.revealed.has(card.id);

export const shouldAdvance = (card: Hideable, state: State, elapsedMs: number, count: number): boolean =>
  state.isPlaying && !isHidden(card, state) && elapsedMs > HOLD_MS && state.index < count - 1;
