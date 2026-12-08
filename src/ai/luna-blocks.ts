import type { Safe } from './blocks.js';
import { MARK } from './redact.js';

// Codex's default for Luna is 272k tokens. Budget by UTF-8 bytes locally, leaving ample
// room for the prompt and harness without having to send the transcript for token counting.
export const LUNA_BLOCK_BYTES = 192 * 1024;
const PAUSE = 30 * 60 * 1_000;
const OVERLAP = 7; // A moment can contain up to eight messages.

export type LunaBlock = { text: string; allowed: ReadonlySet<number> };

export function lunaBlocks(messages: readonly Safe[]): LunaBlock[] {
  const authors = new Map<string, number>();
  const rows = messages.map(message => {
    if (!authors.has(message.author)) authors.set(message.author, authors.size + 1);
    const at = new Date(message.at).toISOString();
    const heading = `@${at.slice(8, 10)}/${at.slice(5, 7)}\n`;
    const line = `#${message.id} ${at.slice(11, 16)} p${authors.get(message.author)} ${message.text}\n`;
    return { ...message, heading, line, bytes: Buffer.byteLength(line) };
  });
  const blocks: LunaBlock[] = [];
  let firstNew = 0;
  let start = 0;
  while (start < rows.length) {
    let bytes = 0;
    let end = start;
    let pause = 0;
    for (; end < rows.length; end++) {
      const row = rows[end];
      const size = row.bytes + (end === start || row.heading !== rows[end - 1].heading ? row.heading.length : 0);
      if (end > firstNew && bytes >= LUNA_BLOCK_BYTES * 0.875 && row.at - rows[end - 1].at >= PAUSE) {
        pause = end;
      }
      if (bytes + size > LUNA_BLOCK_BYTES) break;
      bytes += size;
    }
    if (end <= firstNew) throw new RangeError('A chat message exceeds the reader budget');
    if (end < rows.length && pause) end = pause;
    const block = rows.slice(start, end);
    const text = block.map((row, index) =>
      (index === 0 || row.heading !== block[index - 1].heading ? row.heading : '') + row.line,
    ).join('');
    blocks.push({ text, allowed: new Set(block.filter(row => !row.text.includes(MARK)).map(row => row.id)) });
    if (end === rows.length) break;
    firstNew = end;
    start = rows[end].at - rows[end - 1].at >= PAUSE ? end : Math.max(start, end - OVERLAP);
  }
  return blocks;
}
