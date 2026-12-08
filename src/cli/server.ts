import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Payload } from '../web/model.js';

export const DEFAULT_PORT = 4818;

// From dist/src/cli/: the compiled page scripts, and the page itself in the project's src/web/.
const WEB_SCRIPTS = new URL('../web/', import.meta.url);
const PAGE = new URL('../../../src/web/index.html', import.meta.url);
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

interface File { type: string; body: string }
export interface Serving { url: string; close: () => Promise<void> }

/** Every file is read at start, so a request can never name a path on disk. */
async function loadFiles(payload: Payload): Promise<Map<string, File>> {
  const names = (await readdir(WEB_SCRIPTS)).filter(name => name.endsWith('.js'));
  const scripts = await Promise.all(names.map(async name =>
    [`web/${name}`, { type: 'text/javascript', body: await readFile(new URL(name, WEB_SCRIPTS), 'utf8') }] as const));
  return new Map<string, File>([
    ['', { type: 'text/html', body: await readFile(PAGE, 'utf8') }],
    ['data', { type: 'application/json', body: JSON.stringify(payload) }],
    ...scripts,
  ]);
}

function reply(res: ServerResponse, status: number, file: File = { type: 'text/plain', body: '' }): void {
  res.writeHead(status, { ...HEADERS, 'Content-Type': `${file.type}; charset=utf-8` });
  res.end(file.body);
}

function handler(files: Map<string, File>, prefix: string, port: () => number) {
  return (req: IncomingMessage, res: ServerResponse): void => {
    // Checking Host blocks pages that point their own domain at this machine.
    if (![`127.0.0.1:${port()}`, `localhost:${port()}`].includes(req.headers.host ?? '')) return reply(res, 403);
    if (req.method !== 'GET') return reply(res, 405);
    const path = (req.url ?? '').split('?')[0];
    const file = path.startsWith(prefix) ? files.get(path.slice(prefix.length)) : undefined;
    return file ? reply(res, 200, file) : reply(res, 404);
  };
}

const listen = (server: Server, port: number): Promise<void> => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => {
    server.off('error', reject);
    resolve();
  });
});

/** Serves the page on this computer only, under a random address that other pages cannot guess. */
export async function serve(payload: Payload, preferredPort = DEFAULT_PORT): Promise<Serving> {
  const prefix = `/${randomBytes(16).toString('hex')}/`;
  const files = await loadFiles(payload);
  const server: Server = createServer();
  const port = (): number => (server.address() as AddressInfo).port;
  server.on('request', handler(files, prefix, port));
  try {
    await listen(server, preferredPort);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
    await listen(server, 0);
  }
  return {
    url: `http://127.0.0.1:${port()}${prefix}`,
    close: () => new Promise(resolve => {
      server.closeAllConnections();
      server.close(() => resolve());
    }),
  };
}
