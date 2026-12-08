import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openCommand } from '../src/cli/open.js';
import { buildPayload } from '../src/cli/payload.js';
import { serve } from '../src/cli/server.js';
import { view } from '../src/cli/view.js';
import { makeZip } from './helpers.js';

const CHAT = [
  '[13/01/26, 10:00:00] Ana: mi cel es 33 1234 5678',
  '[13/01/26, 10:01:00] Beto: jaja',
].join('\n');
const FIRST_AT = Date.UTC(2026, 0, 13, 10, 0, 0);

async function setup(ai?: object, chat = CHAT) {
  const dir = await mkdtemp(join(tmpdir(), 'chat-'));
  const zip = join(dir, 'chat.zip');
  await writeFile(zip, makeZip({ '_chat.txt': chat }));
  const out = join(dir, 'salida');
  await mkdir(out);
  if (ai) await writeFile(join(out, 'ia.json'), JSON.stringify(ai));
  return { zip, out };
}

/** fetch refuses to set Host, so the strict checks are tried with a plain request. */
const statusOf = (url: string, headers: Record<string, string> = {}, method = 'GET') =>
  new Promise<number>((resolve, reject) => {
    const req = request(url, { method, headers }, res => { res.resume(); resolve(res.statusCode ?? 0); });
    req.on('error', reject);
    req.end();
  });

test('the payload crosses out the first message and keeps the AI choice only for the same chat', async () => {
  const same = { verdict: { title: 'T', text: 'x' }, chat: { total: 2, firstAt: FIRST_AT } };
  const a = await setup(same);
  const found = await buildPayload(a.zip, a.out);
  assert.equal(found.first?.text, 'mi cel es [tachado]');
  assert.equal(found.ai?.verdict?.title, 'T');
  assert.equal(found.note, null);

  const b = await setup({ ...same, chat: { total: 999, firstAt: FIRST_AT } });
  const other = await buildPayload(b.zip, b.out);
  assert.equal(other.ai, null);
  assert.match(other.note ?? '', /otro chat/);

  const c = await setup();
  assert.equal((await buildPayload(c.zip, c.out)).ai, null);
});

test('the payload rejects a choice with another first message or no stamp', async () => {
  const later = await setup({ verdict: { title: 'T', text: 'x' }, chat: { total: 2, firstAt: FIRST_AT + 60_000 } });
  assert.match((await buildPayload(later.zip, later.out)).note ?? '', /otro chat/);
  const unstamped = await setup({ verdict: { title: 'T', text: 'x' } });
  assert.equal((await buildPayload(unstamped.zip, unstamped.out)).ai, null);
  const broken = await setup();
  await writeFile(join(broken.out, 'ia.json'), '{ no es json');
  assert.match((await buildPayload(broken.zip, broken.out)).note ?? '', /otro chat/);
});

test('the first message is cut, and a photo is passed over', async () => {
  const long = await setup(undefined, `[13/01/26, 10:00:00] Ana: ${'a'.repeat(300)}\n[13/01/26, 10:01:00] Beto: jaja`);
  assert.equal((await buildPayload(long.zip, long.out)).first?.text.length, 220);
  const photo = await setup(undefined, '[13/01/26, 10:00:00] Ana: ‎imagen omitida\n[13/01/26, 10:01:00] Beto: jaja');
  assert.equal((await buildPayload(photo.zip, photo.out)).first?.text, 'jaja');
});

test('the server answers only on its own address and with a strict policy', async () => {
  const { zip, out } = await setup();
  const payload = await buildPayload(zip, out);
  const server = await serve(payload, 0);
  try {
    const url = new URL(server.url);
    assert.match(url.pathname, /^\/[0-9a-f]{32}\/$/);
    const page = await fetch(server.url);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy') ?? '', /default-src 'self'/);
    assert.equal(page.headers.get('cache-control'), 'no-store');
    const data = await (await fetch(new URL('data', server.url))).json();
    assert.equal(data.recap.total, 2);
    assert.equal((await fetch(new URL('web/cards.js', server.url))).status, 200);
    assert.equal(await statusOf(`http://${url.host}/`), 404);
    assert.equal(await statusOf(new URL('nope', server.url).href), 404);
    assert.equal(await statusOf(`${server.url}web/..%2F..%2Fpackage.json`), 404);
    assert.equal(await statusOf(server.url, {}, 'POST'), 405);
    assert.equal(await statusOf(server.url, { host: 'evil.example' }), 403);
  } finally {
    await server.close();
  }
});

test('the server takes another port when the one asked for is busy', async () => {
  const { zip, out } = await setup();
  const payload = await buildPayload(zip, out);
  const first = await serve(payload, 0);
  const second = await serve(payload, Number(new URL(first.url).port));
  try {
    assert.notEqual(new URL(first.url).port, new URL(second.url).port);
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
});

test('ver prints the address without names and opens the browser', async () => {
  const { zip, out } = await setup();
  const lines: string[] = [];
  const opened: string[] = [];
  const stop = new AbortController();
  const done = view([zip], text => { lines.push(text); }, out, url => { opened.push(url); }, stop.signal);
  while (opened.length === 0) await new Promise(resolve => setTimeout(resolve, 20));
  stop.abort();
  assert.equal(await done, 0);
  assert.match(lines.join('\n'), /http:\/\/127\.0\.0\.1:\d+\//);
  assert.doesNotMatch(lines.join('\n'), /Ana|Beto|cel/);
  assert.equal(opened.length, 1);
});

test('ver explains how to use it and says when the choice is from another chat', async () => {
  const lines: string[] = [];
  const never = new AbortController().signal;
  assert.equal(await view([], text => { lines.push(text); }, '/nowhere', () => {}, never), 1);
  assert.match(lines.join('\n'), /Uso: ver/);

  const { zip, out } = await setup({ chat: { total: 1, firstAt: FIRST_AT } });
  const stop = new AbortController();
  stop.abort();
  const said: string[] = [];
  assert.equal(await view([zip], text => { said.push(text); }, out, () => {}, stop.signal), 0);
  assert.match(said.join('\n'), /otro chat/);
});

test('chooses the opener for each system', () => {
  assert.deepEqual(openCommand('darwin', 'u'), ['open', ['u']]);
  assert.deepEqual(openCommand('win32', 'u'), ['cmd', ['/c', 'start', '', 'u']]);
  assert.deepEqual(openCommand('linux', 'u'), ['xdg-open', ['u']]);
});
