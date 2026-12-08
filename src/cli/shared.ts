import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { AmbiguousDateError, type DateOrder } from '../readers/dates.js';
import { ChatError } from '../types.js';

export type Print = (line: string) => void;

export const isOrder = (value: string | undefined): value is DateOrder => value === 'dmy' || value === 'mdy';

/** `<path> [--orden dmy|mdy]`, or null when the arguments are wrong. */
export function chatArgs(args: readonly string[]): { path: string; order?: DateOrder } | null {
  const [path, flag, order] = args;
  if (!path) return null;
  if (flag === undefined) return { path };
  return flag === '--orden' && isOrder(order) ? { path, order } : null;
}

/** The Codex workflow adds a final flag to the existing chat arguments. */
export function readerArgs(args: readonly string[]) {
  const codex = args.length > 1 && args.at(-1) === '--codex';
  const chat = chatArgs(codex ? args.slice(0, -1) : args);
  return chat && { ...chat, codex };
}

/** Other errors may quote paths, which carry contact names, so only a fixed line is shown. */
export async function guard(print: Print, unexpected: string, work: () => Promise<void>): Promise<number> {
  try {
    await work();
    return 0;
  } catch (error) {
    if (error instanceof AmbiguousDateError) {
      print(`${error.message} Vuelve a correr con --orden dmy (día/mes) o --orden mdy (mes/día).`);
      return 2;
    }
    print(error instanceof ChatError ? error.message : unexpected);
    return 1;
  }
}

/** Every new chat starts clean: nothing the AI chose for an earlier one may pass for this one. */
export async function forgetEarlierChoice(outDir: string): Promise<void> {
  await rm(join(outDir, 'ia'), { recursive: true, force: true });
  await rm(join(outDir, 'ia.json'), { force: true });
}
