#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { apply, clean, gather, prepare, readCodex } from './ai.js';
import { count } from './count.js';
import { openBrowser } from './open.js';
import type { Print } from './shared.js';
import { view } from './view.js';

// Three levels above dist/src/cli/ is the project root, wherever the command is run from.
const OUT_DIR = fileURLToPath(new URL('../../../salida', import.meta.url));

const print: Print = line => console.log(line);

/** The page stays up until Ctrl+C. */
function untilInterrupted(): AbortSignal {
  const stop = new AbortController();
  process.once('SIGINT', () => stop.abort());
  return stop.signal;
}

const commands = new Map<string, (args: string[]) => Promise<number>>([
  ['contar', args => count(args, print, OUT_DIR)],
  ['preparar', args => prepare(args, print, OUT_DIR)],
  ['leer-codex', args => readCodex(args, print, OUT_DIR)],
  ['finalistas', () => gather(print, OUT_DIR)],
  ['aplicar', () => apply(print, OUT_DIR)],
  ['limpiar', () => clean(print, OUT_DIR)],
  ['ver', args => view(args, print, OUT_DIR, openBrowser, untilInterrupted())],
]);

const [name, ...args] = process.argv.slice(2);
const command = commands.get(name ?? '');
if (command) process.exitCode = await command(args);
else {
  print(`Comandos: ${[...commands.keys()].join(', ')}`);
  process.exitCode = 1;
}
