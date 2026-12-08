import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { count } from '../src/cli/count.js';
import { makeZip } from './helpers.js';

async function run(chat: string, ...extra: string[]) {
  const dir = await mkdtemp(join(tmpdir(), 'chat-'));
  const path = join(dir, 'chat.zip');
  await writeFile(path, makeZip({ '_chat.txt': chat }));
  const lines: string[] = [];
  const code = await count([path, ...extra], line => lines.push(line), join(dir, 'salida'));
  return { code, screen: lines.join('\n'), dir };
}

test('writes the numbers and keeps names and text off the screen', async () => {
  const { code, screen, dir } = await run('[31/12/25, 11:00:00] Zoe: viejo\n[13/01/26, 10:00:00] Anabel: hola\n[13/01/26, 10:01:00] Roberto: qué onda');
  assert.equal(code, 0);
  assert.match(screen, /2 mensajes, 1 bloques \(de 2026\)/);
  assert.doesNotMatch(screen, /Anabel|Roberto|hola/);
  const saved = JSON.parse(await readFile(join(dir, 'salida', 'numeros.json'), 'utf8'));
  assert.equal(saved.total, 2);
  assert.equal(saved.people.length, 2);
});

test('asks for the date order when it cannot be known', async () => {
  const chat = '01/02/26, 10:00 - A: x\n01/03/26, 10:00 - B: y';
  const first = await run(chat);
  assert.equal(first.code, 2);
  assert.match(first.screen, /--orden/);
  assert.equal((await run(chat, '--orden', 'dmy')).code, 0);
});

test('explains problems without a stack trace', async () => {
  const { code, screen } = await run('una lista del súper');
  assert.equal(code, 1);
  assert.match(screen, /no parece un chat/);
  assert.match(screen, /Android.*"Incluir archivos".*audios y stickers/);
  assert.match(screen, /"Sin archivos"/);
  assert.equal(await count([], () => {}, 'no-se-usa'), 1);
});

const CHAT = '13/01/26, 10:00 - Anabel: hola\n13/01/26, 10:01 - Roberto: qué onda';

async function runAt(path: string, outDir: string) {
  const lines: string[] = [];
  const code = await count([path], line => lines.push(line), outDir);
  return { code, screen: lines.join('\n') };
}

test('does not repeat the path of a file it cannot open', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'chat-'));
  const { code, screen } = await runAt(join(dir, 'Chat de WhatsApp con Anabel.zip'), join(dir, 'salida'));
  assert.equal(code, 1);
  assert.match(screen, /No se pudo abrir el archivo/);
  assert.doesNotMatch(screen, /Anabel|\//);
});

test('an unexpected error is short, with no stack trace and no paths', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'chat-'));
  const chat = join(dir, 'chat.txt');
  await writeFile(chat, CHAT);
  // A file where the output folder should be: nothing can be written there.
  const { code, screen } = await runAt(chat, join(chat, 'salida'));
  assert.equal(code, 1);
  assert.match(screen, /^Algo salió mal[^\n]*$/);
  assert.doesNotMatch(screen, /chat\.txt|salida\/|\//);
});

test('old numbers are deleted before a new chat is read', async () => {
  const { dir } = await run(CHAT);
  const outDir = join(dir, 'salida');
  assert.equal((await runAt(join(dir, 'no-existe.zip'), outDir)).code, 1);
  await assert.rejects(access(join(outDir, 'numeros.json')), { code: 'ENOENT' });
});

test('the command writes salida/ in the project, not in the current folder', async () => {
  // A copy of the build stands in for the project, so the real salida/ is never touched.
  const project = await mkdtemp(join(tmpdir(), 'project-'));
  const elsewhere = await mkdtemp(join(tmpdir(), 'elsewhere-'));
  await cp(fileURLToPath(new URL('../src', import.meta.url)), join(project, 'dist', 'src'), { recursive: true });
  await writeFile(join(project, 'package.json'), '{"type":"module"}');
  await writeFile(join(elsewhere, 'chat.txt'), CHAT);
  const main = join(project, 'dist', 'src', 'cli', 'main.js');
  // No coverage for the child: the copy would show up in the report as more source files.
  const env = { ...process.env, NODE_V8_COVERAGE: '' };
  await promisify(execFile)(process.execPath, [main, 'contar', 'chat.txt'], { cwd: elsewhere, env });
  await access(join(project, 'salida', 'numeros.json'));
  await assert.rejects(access(join(elsewhere, 'salida')), { code: 'ENOENT' });
});
