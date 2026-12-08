import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { blocksOf, toSafe } from '../ai/blocks.js';
import { lunaBlocks } from '../ai/luna-blocks.js';
import { readChat } from '../readers/index.js';
import { buildRecap } from '../stats/recap.js';
import { ChatError } from '../types.js';
import { cutYear } from '../year.js';
import { forgetEarlierChoice, guard, readerArgs, type Print } from './shared.js';

const USAGE = 'Uso: contar <chat.zip o chat.txt> [--orden dmy|mdy] [--codex]';
/** Other errors may quote paths, which carry contact names, so only this is shown. */
const UNEXPECTED = 'Algo salió mal y no se guardaron los números. Revisa los permisos y el espacio en disco.';

export async function count(args: readonly string[], print: Print, outDir: string): Promise<number> {
  const file = join(outDir, 'numeros.json');
  return guard(print, UNEXPECTED, async () => {
    // Whatever an earlier chat left must not pass for this one if reading it fails.
    await rm(file, { force: true });
    await forgetEarlierChoice(outDir);
    const parsed = readerArgs(args);
    if (!parsed) throw new ChatError(USAGE);
    const chat = cutYear(await readChat(parsed.path, parsed.order));
    const recap = buildRecap(chat);
    // The same blocks "preparar" will make: one reader each.
    const { messages } = toSafe(chat);
    const plan = parsed.codex ? lunaBlocks(messages) : null;
    const blocks = plan?.length ?? blocksOf(messages).length;
    await mkdir(outDir, { recursive: true });
    await writeFile(file, JSON.stringify(recap, null, 2));
    // No names or message text here: the skill reads this before the person says yes.
    print(`Listo: ${recap.total} mensajes, ${blocks} bloques (de ${recap.year}), ${recap.people.length} personas, ${recap.isGroup ? 'grupo' : 'chat de dos'}.`);
    if (plan) print(`GPT-6 Luna: ${plan.reduce((bytes, block) => bytes + Buffer.byteLength(block.text), 0)} bytes de texto tachado.`);
    if (recap.mayBeTruncated) print('Aviso: la exportación puede estar cortada y empezar tarde.');
    print(`Números guardados en ${file}`);
  });
}
