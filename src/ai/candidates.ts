import { line, type Safe } from './blocks.js';
import { asObject, idList, objectAt, objectIn, shortText } from './json.js';

export const TYPES = ['funny', 'deep', 'drama', 'affection'] as const;
export type Candidate = { type: (typeof TYPES)[number]; ids: number[]; why: string; score: number };

/** What one reader may propose of each type, and what goes on to the final pick. */
const PER_REPLY = 8;
const PER_TYPE = 6;
const MAX_IDS = 8;
const CONTEXT = 2;
const MAX_SHOWN = 20;
/** Objects tried when a reply has text with braces around the one that counts. */
const MAX_TRIES = 20;
const OPENING = /\{\s*"candidates"/g;

const score = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(10, Math.max(1, Math.round(value))) : 5;

/** The candidates array of a reply, or null when there is none to read. */
function candidateList(reply: string): unknown[] | null {
  const whole = objectIn(reply)?.candidates;
  if (Array.isArray(whole)) return whole;
  const starts = [...reply.matchAll(OPENING)].map(found => found.index).reverse().slice(0, MAX_TRIES);
  for (const start of starts) {
    const list = objectAt(reply, start)?.candidates;
    if (Array.isArray(list)) return list;
  }
  return null;
}

/** Best score first, each moment (same type and ids) once, and at most `max` of each type. */
function best(candidates: readonly Candidate[], max: number): Candidate[] {
  return TYPES.flatMap(type => {
    const taken = new Set<string>();
    return candidates
      .filter(c => c.type === type)
      .sort((a, b) => b.score - a.score)
      .filter(c => {
        const key = [...c.ids].sort((x, y) => x - y).join();
        return !taken.has(key) && taken.add(key);
      })
      .slice(0, max);
  });
}

/** Null when the reply cannot be read at all; an empty list means it had nothing to offer. */
export function parseCandidates(reply: string, allowed: ReadonlySet<number>): Candidate[] | null {
  const list = candidateList(reply);
  if (!list) return null;
  return best(list.flatMap(item => {
    const found = asObject(item);
    const type = TYPES.find(t => t === found?.type);
    const ids = idList(found?.ids, allowed, MAX_IDS);
    return found && type && ids.length ? [{ type, ids, why: shortText(found.why, 120), score: score(found.score) }] : [];
  }), PER_REPLY);
}

export const finalists = (candidates: readonly Candidate[]): Candidate[] => best(candidates, PER_TYPE);

/** "sections" holds, for each section of the text, the message numbers it shows. */
export function finalistsText(
  chosen: readonly Candidate[],
  messages: readonly Safe[],
): { text: string; sections: number[][] } {
  const position = new Map(messages.map((m, i) => [m.id, i]));
  const sections = chosen.map(candidate => {
    const at = candidate.ids.map(id => position.get(id)!);
    const from = Math.max(0, Math.min(...at) - CONTEXT);
    const to = Math.min(Math.max(...at) + CONTEXT + 1, from + MAX_SHOWN);
    const shown = messages.slice(from, to);
    return { head: `## ${candidate.type} (${candidate.score}): ${candidate.why}`, shown };
  });
  return {
    text: sections.map(({ head, shown }) => [head, ...shown.map(line)].join('\n')).join('\n\n'),
    sections: sections.map(({ shown }) => shown.map(m => m.id)),
  };
}
