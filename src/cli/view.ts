import { ChatError } from '../types.js';
import { buildPayload } from './payload.js';
import { serve } from './server.js';
import { chatArgs, guard, type Print } from './shared.js';

const USAGE = 'Uso: ver <chat.zip o chat.txt> [--orden dmy|mdy]';
const UNEXPECTED = 'Algo salió mal y no se pudo abrir la página. Corre el comando otra vez.';

const stopped = (signal: AbortSignal): Promise<void> => new Promise(resolve => {
  if (signal.aborted) resolve();
  else signal.addEventListener('abort', () => resolve(), { once: true });
});

/** Serves the cards until `stop`; prints only the address, never a name. */
export const view = (
  args: readonly string[], print: Print, outDir: string, open: (url: string) => void, stop: AbortSignal,
): Promise<number> =>
  guard(print, UNEXPECTED, async () => {
    const parsed = chatArgs(args);
    if (!parsed) throw new ChatError(USAGE);
    const payload = await buildPayload(parsed.path, outDir, parsed.order);
    const server = await serve(payload);
    try {
      if (payload.note) print(`Aviso: ${payload.note}`);
      print(`Listo: abre ${server.url}`);
      print('Ctrl+C para cerrar.');
      open(server.url);
      await stopped(stop);
    } finally {
      await server.close();
    }
  });
