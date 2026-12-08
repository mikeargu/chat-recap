import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { blocksOf, toSafe, type Safe } from '../ai/blocks.js';
import { finalists, finalistsText, parseCandidates } from '../ai/candidates.js';
import { isEmpty, NOTHING_USABLE, readChoice, type ChatPrint, type Choice, type Moment, type Saved } from '../ai/choice.js';
import { lunaBlocks } from '../ai/luna-blocks.js';
import { readWithLuna } from '../ai/luna.js';
import type { DateOrder } from '../readers/dates.js';
import { readChat } from '../readers/index.js';
import { ChatError } from '../types.js';
import { cutYear } from '../year.js';
import { choiceReport, unusedLine } from './report.js';
import { forgetEarlierChoice, guard, readerArgs, type Print } from './shared.js';

const USAGE = 'Uso: preparar <chat.zip o chat.txt> [--orden dmy|mdy] [--codex]';
const UNEXPECTED = 'Algo salió mal. Revisa los permisos y el espacio en disco, y empieza de nuevo.';
const CANDIDATE_FILE = /^candidatos-\d+\.json$/;

type Store = { isGroup: boolean; aliases: Record<string, string>; messages: Safe[]; chat: ChatPrint; codexRun?: string };

const temp = (outDir: string, name = ''): string => join(outDir, 'ia', name);

const removeTemp = (outDir: string): Promise<void> => rm(temp(outDir), { recursive: true, force: true });

async function readStep(outDir: string, name: string, before: string): Promise<string> {
  try {
    return await readFile(temp(outDir, name), 'utf8');
  } catch {
    throw new ChatError(`Falta un paso: primero ${before}.`);
  }
}

const loadStore = async (outDir: string): Promise<Store> =>
  JSON.parse(await readStep(outDir, 'mensajes.json', 'corre "preparar"')) as Store;

async function writeBlocks(path: string, order: DateOrder | undefined, codex: boolean, print: Print, outDir: string): Promise<void> {
  const chat = cutYear(await readChat(path, order));
  const { messages, aliases } = toSafe(chat);
  await mkdir(temp(outDir), { recursive: true });
  const store: Store = {
    isGroup: chat.isGroup, aliases, messages,
    chat: { total: chat.messages.length, firstAt: chat.messages[0].at },
  };
  if (codex) store.codexRun = basename(await mkdtemp(temp(outDir, 'codex-')));
  await writeFile(temp(outDir, 'mensajes.json'), JSON.stringify(store));
  if (codex) {
    print(`Listo: ${messages.length} mensajes en ${lunaBlocks(messages).length} bloques para GPT-6 Luna.`);
    return;
  }
  const blocks = blocksOf(messages);
  print(`Listo: ${messages.length} mensajes en ${blocks.length} bloques.`);
  for (const [b, parts] of blocks.entries()) {
    const paths = parts.map((_, p) => temp(outDir, `bloque-${b + 1}-parte-${p + 1}.txt`));
    for (const [p, part] of parts.entries()) await writeFile(paths[p], part);
    for (const path of paths) print(`Bloque ${b + 1}: ${path}`);
  }
}

export const prepare = (args: readonly string[], print: Print, outDir: string): Promise<number> =>
  guard(print, UNEXPECTED, async () => {
    // Nothing from an earlier chat may be mixed into this one, whatever happens next.
    await forgetEarlierChoice(outDir);
    const parsed = readerArgs(args);
    if (!parsed) throw new ChatError(USAGE);
    try {
      await writeBlocks(parsed.path, parsed.order, parsed.codex, print, outDir);
    } catch (error) {
      await removeTemp(outDir);
      throw error;
    }
  });

export const readCodex = (
  args: readonly string[], print: Print, outDir: string, executable = 'codex',
): Promise<number> => guard(print, UNEXPECTED, async () => {
  if (args.length !== 1 || args[0] !== '--confirmar') {
    throw new ChatError('Con permiso para enviar el chat tachado a OpenAI, corre leer-codex --confirmar.');
  }
  const { messages, codexRun } = await loadStore(outDir);
  if (!codexRun) throw new ChatError('Primero corre preparar con --codex.');
  const dir = temp(outDir, codexRun);
  const blocks = lunaBlocks(messages);
  const completed = new Set(await readdir(dir));
  for (const [index, block] of blocks.entries()) {
    const name = `candidatos-${index + 1}.json`;
    const file = join(dir, name);
    if (completed.has(name) && parseCandidates(await readFile(file, 'utf8'), block.allowed)) continue;
    print(`GPT-6 Luna, bloque ${index + 1} de ${blocks.length}.`);
    const reply = await readWithLuna(block.text, executable);
    const candidates = parseCandidates(reply.text, block.allowed);
    if (!candidates) throw new ChatError('La respuesta quedó ilegible. Repite leer-codex --confirmar para retomar los bloques pendientes.');
    const pending = join(dir, `${name}.${randomUUID()}`);
    await writeFile(pending, JSON.stringify({ candidates }));
    await rename(pending, file);
    if (reply.usage) {
      const { input_tokens, cached_input_tokens, output_tokens } = reply.usage;
      print(`Uso: ${input_tokens} tokens de entrada, ${cached_input_tokens} de caché, ${output_tokens} de salida.`);
    }
  }
  print(`Lectura completa: ${blocks.length} bloques de GPT-6 Luna.`);
});

/** Who is in the chat, by the names the AI sees; the skill does not read the real numbers. */
function membersText(messages: readonly Safe[], isGroup: boolean): string {
  const counts = new Map<string, number>();
  for (const m of messages) counts.set(m.author, (counts.get(m.author) ?? 0) + 1);
  return [
    `Chat ${isGroup ? 'de grupo' : 'de dos'}. Integrantes y mensajes de 2026:`,
    ...[...counts].map(([name, total]) => `- ${name} (${total})`),
  ].join('\n');
}

const byNumber = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true });

export const gather = (print: Print, outDir: string): Promise<number> =>
  guard(print, UNEXPECTED, async () => {
    const { messages, isGroup, codexRun } = await loadStore(outDir);
    const allowed = new Set(messages.map(m => m.id));
    const directory = temp(outDir, codexRun);
    const available = new Set(await readdir(directory));
    const plan = codexRun ? lunaBlocks(messages) : null;
    const expected = plan?.map((block, index) => ({ name: `candidatos-${index + 1}.json`, allowed: block.allowed }));
    const reads = expected ?? [...available].filter(n => CANDIDATE_FILE.test(n)).sort(byNumber).map(name => ({ name, allowed }));
    const replies = await Promise.all(reads.filter(read => available.has(read.name)).map(async read => ({
      name: read.name, found: parseCandidates(await readFile(join(directory, read.name), 'utf8'), read.allowed),
    })));
    const unreadable = replies.filter(r => r.found === null).map(r => r.name);
    const finished = replies.length - unreadable.length;
    if (plan && finished < plan.length) {
      print(`Lectura parcial: ${finished} de ${plan.length} bloques. Retoma con leer-codex --confirmar.`);
    }
    if (unreadable.length > 0) {
      print(`No se pudieron leer: ${unreadable.join(', ')}. Hay que repetir esos lectores.`);
    }
    const best = finalists(replies.flatMap(r => r.found ?? []));
    if (best.length === 0) throw new ChatError('Los lectores no dejaron ningún candidato que se pueda usar.');
    const { text, sections } = finalistsText(best, messages);
    await writeFile(temp(outDir, 'finalistas.txt'), `${membersText(messages, isGroup)}\n\n${text}`);
    await writeFile(temp(outDir, 'vistos.json'), JSON.stringify(sections));
    print(`Listo: ${best.length} finalistas en ${temp(outDir, 'finalistas.txt')}`);
  });

/** Gives unsaved contacts their number back; it stays on this computer. */
function withRealNames(choice: Choice, aliases: Store['aliases']): Choice {
  const real = (name: string): string => (Object.hasOwn(aliases, name) ? aliases[name] : name);
  const named = <T extends Moment>(moment: T): T =>
    ({ ...moment, quotes: moment.quotes.map(q => ({ ...q, author: real(q.author) })) });
  return {
    ...choice,
    ...(choice.funniest && { funniest: named(choice.funniest) }),
    ...(choice.deep && { deep: named(choice.deep) }),
    ...(choice.drama && { drama: named(choice.drama) }),
    ...(choice.awards && { awards: choice.awards.map(a => ({ ...a, name: real(a.name) })) }),
  };
}

export const apply = (print: Print, outDir: string): Promise<number> =>
  guard(print, UNEXPECTED, async () => {
    const { messages, aliases, isGroup, chat } = await loadStore(outDir);
    const sections = JSON.parse(await readStep(outDir, 'vistos.json', 'corre "finalistas"')) as number[][];
    const reply = await readStep(outDir, 'eleccion.json', 'escribe la elección');
    // The names the AI saw, so that it can only pick people it was shown.
    const people = [...new Set(messages.map(m => m.author))];
    const { choice, unused } = readChoice(reply, { messages, sections, people, isGroup });
    if (isEmpty(choice)) {
      if (unused.length > 0) print(unusedLine(unused));
      throw new ChatError(NOTHING_USABLE);
    }
    const saved: Saved = { ...withRealNames(choice, aliases), chat };
    await writeFile(join(outDir, 'ia.json'), JSON.stringify(saved, null, 2));
    await removeTemp(outDir);
    print(`Listo: la elección quedó en ${join(outDir, 'ia.json')} y se borraron los temporales.`);
    for (const line of choiceReport(choice, unused)) print(line);
  });

export const clean = (print: Print, outDir: string): Promise<number> =>
  guard(print, UNEXPECTED, async () => {
    await removeTemp(outDir);
    print('Temporales borrados.');
  });
