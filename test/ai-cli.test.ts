import assert from 'node:assert/strict';
import { access, mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { apply, clean, gather, prepare, readCodex } from '../src/cli/ai.js';
import { count } from '../src/cli/count.js';
import { makeZip } from './helpers.js';

const PAIR = [
  '[13/01/26, 10:00:00] Anabel: te presto mi clave: hola123',
  '[13/01/26, 10:01:00] +52 1 33 1111 2222: jajaja no manches',
];
const GROUP = [
  '[13/01/26, 10:00:00] Anabel: buenas',
  '[13/01/26, 10:01:00] +52 1 33 1111 2222: jajaja no manches',
  '[13/01/26, 10:02:00] Beto: ya llegué',
];

async function setup(lines: string[] = PAIR) {
  const dir = await mkdtemp(join(tmpdir(), 'chat-'));
  const zip = join(dir, 'chat.zip');
  await writeFile(zip, makeZip({ '_chat.txt': lines.join('\n') }));
  const out = join(dir, 'salida');
  const screen: string[] = [];
  return { zip, out, screen, print: (text: string) => { screen.push(text); } };
}

const missing = (path: string) => assert.rejects(access(path), { code: 'ENOENT' });
const text = (path: string) => readFile(path, 'utf8');

test('goes from a zip to the checked choice and removes the temporary files', async () => {
  const { zip, out, screen, print } = await setup();
  assert.equal(await prepare([zip], print, out), 0);
  assert.match(screen.join('\n'), /2 mensajes en 1 bloques/);
  const part = await text(join(out, 'ia', 'bloque-1-parte-1.txt'));
  assert.match(part, /Anabel: te presto mi clave \[tachado\]/);
  assert.doesNotMatch(part, /hola123|1111/);

  await writeFile(join(out, 'ia', 'candidatos-1.json'), '{"candidates":[{"type":"funny","ids":[1],"why":"risa","score":8}]}');
  assert.equal(await gather(print, out), 0);
  const sections = JSON.parse(await text(join(out, 'ia', 'vistos.json')));
  assert.deepEqual(sections, [[0, 1]]);
  await writeFile(join(out, 'ia', 'eleccion.json'),
    '{"funniest":{"ids":[1],"why":"risa"},"verdict":{"title":"Compas","text":"se llevan"}}');
  assert.equal(await apply(print, out), 0);

  const saved = JSON.parse(await text(join(out, 'ia.json')));
  assert.equal(saved.funniest.quotes[0].author, '+52 1 33 1111 2222');
  assert.deepEqual(saved.chat, { total: 2, firstAt: Date.UTC(2026, 0, 13, 10, 0, 0) });
  await missing(join(out, 'ia'));
  assert.doesNotMatch(screen.join('\n'), /Anabel|manches|hola123/);
});

test('explains missing steps', async () => {
  const { zip, out, screen, print } = await setup();
  assert.equal(await gather(print, out), 1);
  assert.equal(await prepare([], print, out), 1);
  assert.equal(await prepare([zip], print, out), 0);
  assert.equal(await gather(print, out), 1);
  assert.match(screen.join('\n'), /ningún candidato/);
  assert.equal(await apply(print, out), 1);
  assert.match(screen.join('\n'), /Falta un paso/);
  assert.equal(await clean(print, out), 0);
  await missing(join(out, 'ia'));
});

test('the AI sees aliases, and every shown name goes back through them', async () => {
  const { zip, out, screen, print } = await setup(GROUP);
  await prepare([zip], print, out);
  const finalists = async () => {
    await writeFile(join(out, 'ia', 'candidatos-1.json'), '{"candidates":[{"type":"funny","ids":[0,1,2],"why":"x","score":8}]}');
    await gather(print, out);
    return text(join(out, 'ia', 'finalistas.txt'));
  };
  const shown = await finalists();
  assert.match(shown, /Persona 1: jajaja/);
  assert.match(shown, /- Persona 1 \(1\)/);
  assert.match(shown, /- Anabel \(1\)/);
  assert.match(shown, /grupo/);
  assert.doesNotMatch(shown, /1111/);
  await writeFile(join(out, 'ia', 'eleccion.json'), JSON.stringify({
    deep: { ids: [0, 1], why: 'x' },
    awards: [{ name: 'Persona 1', title: 'El risueño', why: 'x' }, { name: '+52 1 33 1111 2222', title: 'No', why: '' }],
  }));
  assert.equal(await apply(print, out), 0);
  const saved = JSON.parse(await text(join(out, 'ia.json')));
  assert.deepEqual(saved.awards.map((a: { name: string }) => a.name), ['+52 1 33 1111 2222']);
  assert.deepEqual(saved.deep.quotes.map((q: { author: string }) => q.author), ['Anabel', '+52 1 33 1111 2222']);
  assert.doesNotMatch(screen.join('\n'), /1111/);
});

test('says which candidate files could not be read and still uses the rest', async () => {
  const { zip, out, screen, print } = await setup();
  await prepare([zip], print, out);
  await writeFile(join(out, 'ia', 'candidatos-2.json'), 'no pude');
  await writeFile(join(out, 'ia', 'candidatos-10.json'), '{"candidates":[{"type":"funny","ids":[1],"score":8}');
  await writeFile(join(out, 'ia', 'candidatos-1.json'), '{"candidates":[{"type":"funny","ids":[1],"why":"risa","score":8}]}');
  screen.length = 0;
  assert.equal(await gather(print, out), 0);
  const said = screen.join('\n');
  assert.match(said, /candidatos-2\.json, candidatos-10\.json/);
  assert.match(said, /1 finalistas/);

  await writeFile(join(out, 'ia', 'candidatos-1.json'), '{"candidates":[]}');
  screen.length = 0;
  assert.equal(await gather(print, out), 1);
  assert.match(screen.join('\n'), /candidatos-2\.json[^\n]*\n.*ningún candidato/);
});

/** Twelve lines from three people, so a group chat with two sections far apart. */
const TWELVE = Array.from({ length: 12 }, (_, i) =>
  `[13/01/26, 10:${String(i).padStart(2, '0')}:00] ${['Anabel', 'Beto', 'Caro'][i % 3]}: zanahoria ${i}`);

/** Prepares TWELVE and gathers two finalists: a funny one around #1 and a deep one around #10. */
async function twoSections() {
  const chat = await setup(TWELVE);
  await prepare([chat.zip], chat.print, chat.out);
  await writeFile(join(chat.out, 'ia', 'candidatos-1.json'), JSON.stringify({ candidates: [
    { type: 'funny', ids: [1], why: 'x', score: 8 },
    { type: 'deep', ids: [10], why: 'x', score: 7 },
  ] }));
  await gather(chat.print, chat.out);
  const sections = JSON.parse(await text(join(chat.out, 'ia', 'vistos.json')));
  assert.deepEqual(sections, [[0, 1, 2, 3], [8, 9, 10, 11]]);
  chat.screen.length = 0;
  return chat;
}

const authorsOf = (moment: { quotes: { text: string }[] }) => moment.quotes.map(q => q.text);

test('apply keeps the ids of one section, says what it dropped and still succeeds', async () => {
  const { out, screen, print } = await twoSections();
  await writeFile(join(out, 'ia', 'eleccion.json'), JSON.stringify({
    // #1 is in the first section, #10 in the second, #77 was never shown.
    funniest: { ids: [1, 10, 77], why: 'x' },
    deep: { ids: [10, 9], why: 'x' },
  }));
  assert.equal(await apply(print, out), 0);
  const saved = JSON.parse(await text(join(out, 'ia.json')));
  assert.deepEqual(authorsOf(saved.funniest), ['zanahoria 1']);
  assert.deepEqual(authorsOf(saved.deep), ['zanahoria 9', 'zanahoria 10']);
  const said = screen.join('\n');
  assert.match(said, /^Lo chistoso: sí, 1 cita$/m);
  assert.match(said, /^Lo profundo: sí, 2 citas$/m);
  assert.match(said, /^No se usó: lo chistoso \(números que no se mostraron: 1, números de otra sección: 1\)\.$/m);
  assert.doesNotMatch(said, /zanahoria|Anabel|Beto|Caro/);
  await missing(join(out, 'ia'));
});

test('apply says kept or not for every section, with the names the AI saw', async () => {
  const { out, screen, print } = await twoSections();
  await writeFile(join(out, 'ia', 'eleccion.json'), JSON.stringify({
    funniest: { ids: [1], why: 'x' },
    drama: { month: 7, ids: [9, 10], why: 'x' },
    verdict: { title: '', text: 'sin título' },
    awards: [
      { name: 'Beto', title: 'El serio', why: 'x' },
      { name: 'Caro', title: 'La puntual', why: 'x' },
      { name: 'Beto', title: 'Otra vez', why: 'x' },
      { name: '+52 1 33 1111 2222', title: 'Ese', why: 'x' },
      { name: 'Anabel', title: '', why: 'x' },
    ],
  }));
  assert.equal(await apply(print, out), 0);
  const said = screen.join('\n');
  assert.match(said, /^Lo chistoso: sí, 1 cita$/m);
  assert.match(said, /^Lo profundo: no$/m);
  assert.match(said, /^El drama: sí, 2 citas$/m);
  assert.match(said, /^El veredicto: no$/m);
  assert.match(said, /^Los premios: sí, 2 \(Beto, Caro\)$/m);
  const unused = /^No se usó: (.*)$/m.exec(said)![1];
  assert.match(unused, /el drama \(mes pedido, que sale del primer mensaje \(1\)\)/);
  assert.match(unused, /el veredicto \(falta título o texto\)/);
  assert.match(unused, /los premios \(nombres desconocidos: 1, premios sin título: 1, premios repetidos: 1\)/);
  assert.doesNotMatch(said, /1111|zanahoria/);
  assert.equal(await apply(print, out), 1);
});

test('apply reports a clean run as nothing dropped', async () => {
  const { out, screen, print } = await twoSections();
  await writeFile(join(out, 'ia', 'eleccion.json'), '{"verdict":{"title":"Compas","text":"se llevan"}}');
  assert.equal(await apply(print, out), 0);
  const said = screen.join('\n');
  assert.match(said, /^Lo chistoso: no$/m);
  assert.match(said, /^El veredicto: sí$/m);
  assert.match(said, /^Los premios: no$/m);
  assert.match(said, /^No se usó: nada\.$/m);
});

test('apply refuses a choice with nothing usable, says why and keeps the files for a retry', async () => {
  const { out, screen, print } = await twoSections();
  await writeFile(join(out, 'ia', 'eleccion.json'), '{"funniest":{"ids":[77],"why":"x"},"verdict":{"title":"solo título"}}');
  assert.equal(await apply(print, out), 1);
  const said = screen.join('\n');
  assert.match(said, /^No se usó: lo chistoso \(números que no se mostraron: 1, sin citas válidas\); el veredicto \(falta título o texto\)\.$/m);
  assert.match(said, /nada que se pueda usar/);
  await access(join(out, 'ia', 'eleccion.json'));
  await missing(join(out, 'ia.json'));
});

test('prepare clears the earlier run before anything else, even with wrong arguments', async () => {
  const { zip, out, print } = await setup();
  await prepare([zip], print, out);
  await writeFile(join(out, 'ia.json'), '{}');
  assert.equal(await prepare([], print, out), 1);
  await missing(join(out, 'ia'));
  await missing(join(out, 'ia.json'));
  await prepare([zip], print, out);
  assert.equal(await prepare([join(out, 'no-existe.zip')], print, out), 1);
  await missing(join(out, 'ia'));
});

test('prepare deletes its files again when it fails midway', async () => {
  const { zip, out, screen } = await setup();
  let failed = false;
  const print = (line: string) => {
    screen.push(line);
    if (!failed && line.startsWith('Bloque')) {
      failed = true;
      throw new Error('disco lleno en /pruebas/anabel');
    }
  };
  assert.equal(await prepare([zip], print, out), 1);
  await missing(join(out, 'ia'));
  assert.match(screen.at(-1)!, /^Algo salió mal/);
  assert.doesNotMatch(screen.at(-1)!, /anabel|llena|pruebas/i);
});

test('a contact named like an object property is not mixed up with an alias', async () => {
  const { zip, out, print } = await setup([
    '[13/01/26, 10:00:00] constructor: hola',
    '[13/01/26, 10:01:00] toString: qué onda',
  ]);
  await prepare([zip], print, out);
  await writeFile(join(out, 'ia', 'candidatos-1.json'), '{"candidates":[{"type":"funny","ids":[0,1],"score":8}]}');
  await gather(print, out);
  await writeFile(join(out, 'ia', 'eleccion.json'), '{"funniest":{"ids":[0,1],"why":"x"}}');
  assert.equal(await apply(print, out), 0);
  const saved = JSON.parse(await text(join(out, 'ia.json')));
  assert.deepEqual(saved.funniest.quotes.map((q: { author: string }) => q.author), ['constructor', 'toString']);
});

test('clean works when there is nothing to clean', async () => {
  const { out, print } = await setup();
  await mkdir(out, { recursive: true });
  assert.equal(await clean(print, out), 0);
  assert.deepEqual(await readdir(out), []);
});

const many = (total: number): string[] => Array.from({ length: total }, (_, i) => {
  const [hour, minute, second] = [Math.floor(i / 3600), Math.floor((i % 3600) / 60), i % 60].map(n => String(n).padStart(2, '0'));
  return `[13/01/26, ${hour}:${minute}:${second}] ${i % 2 ? 'Beto' : 'Anabel'}: hola ${i}`;
});

test('prepare prints one path per line, so a folder with spaces still works', async () => {
  const { zip, screen, print } = await setup(many(1_200));
  const out = join(zip, '..', 'mi carpeta', 'salida');
  assert.equal(await prepare([zip], print, out), 0);
  const lines = screen.filter(line => line.startsWith('Bloque'));
  assert.deepEqual(lines, [
    `Bloque 1: ${join(out, 'ia', 'bloque-1-parte-1.txt')}`,
    `Bloque 1: ${join(out, 'ia', 'bloque-1-parte-2.txt')}`,
  ]);
  for (const line of lines) await access(line.slice('Bloque 1: '.length));
});

test('contar and preparar agree on how many readers there are', async () => {
  const { zip, out, screen, print } = await setup(many(1_501));
  assert.equal(await count([zip], print, out), 0);
  assert.match(screen.join('\n'), /1501 mensajes, 2 bloques/);
  assert.equal(await prepare([zip], print, out), 0);
  assert.match(screen.join('\n'), /1501 mensajes en 2 bloques/);
});

test('Codex plans and reads the redacted chat once, then uses the existing finalists and choice', async () => {
  const { zip, out, screen, print } = await setup();
  assert.equal(await count([zip, '--codex'], print, out), 0);
  assert.match(screen.join('\n'), /2 mensajes, 1 bloques/);
  assert.equal(await prepare([zip, '--codex'], print, out), 0);
  assert.equal(await gather(print, out), 1);
  assert.match(screen.join('\n'), /Lectura parcial: 0 de 1 bloques/);
  const fake = join(out, 'codex de prueba');
  await writeFile(fake, `#!${process.execPath}
const assert = require('node:assert/strict');
const args = process.argv.slice(2);
assert.equal(args[0], 'exec');
assert.ok(args.includes('gpt-6-luna'));
assert.ok(args.includes('--ephemeral'));
assert.ok(args.includes('--ignore-user-config'));
assert.ok(args.includes('web_search="disabled"'));
assert.ok(args.includes('shell_tool'));
assert.doesNotMatch(args.join(' '), /Anabel|manches|hola123|mensajes\.json/);
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', () => {
  assert.match(input, /@13\\/01\\n#0 10:00 p1 te presto mi clave \\[tachado\\]\\n#1 10:01 p2 jajaja no manches/);
  assert.doesNotMatch(input, /Anabel|hola123|1111/);
  const text = JSON.stringify({ candidates: [{ type: 'funny', ids: [1, 999], why: 'risa', score: 8 }] });
  console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text } }));
  console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 100, cached_input_tokens: 10, output_tokens: 20 } }));
});\n`, { mode: 0o700 });
  assert.equal(await readCodex([], print, out, fake), 1);
  assert.equal(await readCodex(['--confirmar'], print, out, fake), 0);
  assert.match(screen.join('\n'), /100.*entrada.*10.*caché.*20.*salida/);
  assert.equal(await readCodex(['--confirmar'], print, out, '/no-debe-arrancar'), 0);
  assert.equal(await gather(print, out), 0);
  await writeFile(join(out, 'ia', 'eleccion.json'), '{"funniest":{"ids":[1],"why":"risa"}}');
  assert.equal(await apply(print, out), 0);
  const saved = JSON.parse(await text(join(out, 'ia.json')));
  assert.deepEqual(saved.funniest.quotes.map((q: { text: string }) => q.text), ['jajaja no manches']);
  assert.doesNotMatch(screen.join('\n'), /Anabel|manches|hola123|1111/);
});

test('contar forgets the earlier chat\'s choice and temporary files before it reads', async () => {
  const { zip, out, print } = await setup(GROUP);
  await prepare([zip], print, out);
  await writeFile(join(out, 'ia', 'candidatos-1.json'), '{"candidates":[{"type":"funny","ids":[1],"why":"x","score":8}]}');
  await gather(print, out);
  await writeFile(join(out, 'ia', 'eleccion.json'), '{"funniest":{"ids":[1],"why":"x"}}');
  assert.equal(await apply(print, out), 0);
  // The temporary folder is gone after apply; leave one behind as an interrupted run would.
  await mkdir(join(out, 'ia'));
  await writeFile(join(out, 'ia', 'mensajes.json'), '{}');
  await access(join(out, 'ia.json'));

  const other = join(zip, '..', 'otro.txt');
  await writeFile(other, '[13/02/26, 10:00:00] Zoe: hola\n[13/02/26, 10:01:00] Ivo: qué tal');
  assert.equal(await count([other], print, out), 0);
  await missing(join(out, 'ia.json'));
  await missing(join(out, 'ia'));
  await access(join(out, 'numeros.json'));
});

test('contar forgets them even when the new chat cannot be read', async () => {
  const { zip, out, print } = await setup();
  await prepare([zip], print, out);
  await writeFile(join(out, 'ia.json'), '{}');
  assert.equal(await count([join(out, 'no-existe.zip')], print, out), 1);
  await missing(join(out, 'ia.json'));
  await missing(join(out, 'ia'));
  assert.equal(await count([], print, out), 1);
});
