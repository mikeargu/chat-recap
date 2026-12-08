import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChat } from '../src/readers/index.js';
import { classify } from '../src/readers/kinds.js';

const LRM = '\u200E';
const iphone = (body: string, group = 'Grupo') => classify(`${group}: ${LRM}${body}`);
const ana = (body: string) => classify(`Ana: ${body}`);
const isSystem = (rest: string) => {
  const found = classify(rest);
  assert.deepEqual([found.author, found.kind], [null, 'system'], rest);
};

test('1: an Android notice holding ": " is not a person', () => {
  [
    'Ana creó el grupo "Fiesta: 2026"',
    'Creaste el grupo "Fiesta: 2026"',
    'Ana created group "Trip: Oaxaca"',
    'Ana añadió a Beto: Trabajo',
    'Ana removed Beto: Work',
  ].forEach(isSystem);
});

test('2: iPhone notices work when the group name holds ": "', () => {
  const added = iphone('Ana añadió a Caro', 'Los: de siempre');
  assert.deepEqual([added.author, added.kind, added.text], [null, 'system', 'Ana añadió a Caro']);
  assert.deepEqual(added.event, { type: 'join', who: 'Caro' });
  assert.equal(iphone('Ana creó este grupo', 'Los: de siempre').kind, 'system');
});

test('3: recognises more notices', () => {
  const notices = [
    'Ana changed the group description',
    'Ana cambió la descripción del grupo',
    "Ana changed this group's icon",
    'Ana removed the group icon',
    'Ana cambió la foto del grupo',
    "You're now an admin",
    'Ahora eres admin. del grupo',
    'Ahora Beto es admin',
    'Ana turned on disappearing messages. New messages will disappear from this chat.',
    'Ana activó los mensajes temporales.',
    'Your security code with Beto changed. Tap to learn more.',
    'Cambió tu código de seguridad con Beto.',
    'Ana pinned a message',
    'Fijaste un mensaje.',
    'Ana changed their phone number to a new number. Tap to add it.',
    'Ana cambió su número de teléfono.',
  ];
  for (const body of notices) {
    const found = iphone(body);
    assert.deepEqual([found.author, found.kind, found.event], [null, 'system', undefined], body);
  }
  assert.deepEqual(iphone('Caro fue añadida').event, { type: 'join', who: 'Caro' });
  assert.deepEqual(iphone('Beto fue añadido').event, { type: 'join', who: 'Beto' });
});

const chat = (...rests: string[]) => parseChat(rests.map(rest => `13/01/26, 10:00 - ${rest}`).join('\n'));

test('3: an author with only marked plain text is not a person', () => {
  const found = chat(
    `Grupo: ${LRM}Ana hizo algo nuevo`,
    'Ana: hola',
    `Grupo: ${LRM}Otra novedad`,
    `Los: de siempre: ${LRM}Algo más`,
  );
  assert.deepEqual(found.map(m => m.author), [null, 'Ana', null, null]);
  assert.deepEqual(found.map(m => m.kind), ['system', 'text', 'system', 'system']);
});

test('3: real people survive the safety net', () => {
  const direct = chat(
    `Beto: ${LRM}Los mensajes y las llamadas están cifrados de extremo a extremo.`,
    'Beto: hola',
    `Beto: ${LRM}Ubicación: https://example.com`,
    `Caro: ${LRM}sticker omitido`,
    `Caro: ${LRM}Ubicación: https://example.com`,
  );
  assert.deepEqual(direct.map(m => m.author), [null, 'Beto', 'Beto', 'Caro', 'Caro']);
});

test('4: long runs are read quickly', () => {
  const start = performance.now();
  const spaces = ' '.repeat(65_000);
  assert.equal(ana(`a${spaces}b`).text, `a${spaces}b`);
  assert.equal(ana(`a${spaces}<Se editó este mensaje.>`).text, 'a');
  classify(`${'x added '.repeat(30_000)}:`);
  classify(`Ana: ${LRM}${'x added '.repeat(30_000)}:`);
  assert.ok(performance.now() - start < 1000);
});

test('5: text that only mentions notice words is kept', () => {
  const kept = [
    '<adjunto: 1-PHOTO-1.jpg> quién creó el grupo?',
    '<attached: 1-PHOTO-1.jpg> is it end-to-end encrypted?',
    'quién creó el grupo?',
    'dicen que los chats están cifrados de extremo a extremo',
    'I think Ana created the group yesterday',
  ];
  for (const body of kept) assert.equal(ana(`${LRM}${body}`).author, 'Ana', body);
});

test('7: media written in other ways is not text', () => {
  const cases: [string, string, string][] = [
    ['Mi reporte final.pdf (archivo adjunto)', 'media', ''],
    ['Foto del viaje.jpg (file attached)\nmiren', 'image', 'miren'],
    [`mira esto ${LRM}<attached: 1-PHOTO-1.jpg>`, 'image', 'mira esto'],
    [`${LRM}Reporte.pdf • ${LRM}2 páginas ${LRM}documento omitido`, 'media', ''],
    [`Report.pdf ${LRM}document omitted`, 'media', ''],
    [`${LRM}video note omitted`, 'video', ''],
    [`${LRM}Contact card omitted`, 'media', ''],
    ['olvidé el documento omitido', 'text', 'olvidé el documento omitido'],
    ['te mando el reporte.pdf (file attached) luego', 'text', 'te mando el reporte.pdf (file attached) luego'],
  ];
  for (const [body, kind, text] of cases) {
    const found = ana(body);
    assert.deepEqual([found.author, found.kind, found.text], ['Ana', kind, text], body);
  }
  for (const call of ['Llamada perdida', 'Videollamada perdida', 'Missed voice call', 'Missed video call']) {
    isSystem(`Ana: ${LRM}${call}`);
  }
  assert.equal(ana('Llamada perdida').kind, 'text');
});

test('8: messages removed by an admin are deleted', () => {
  assert.equal(ana('This message was deleted by admin Beto.').kind, 'deleted');
  assert.equal(ana('Un admin eliminó este mensaje.').kind, 'deleted');
});

test('9: the exporting person is "Tú"', () => {
  assert.deepEqual(classify('Saliste').event, { type: 'leave', who: 'Tú' });
  assert.deepEqual(classify('You left').event, { type: 'leave', who: 'Tú' });
  assert.deepEqual(classify('Ana added you').event, { type: 'join', who: 'Tú' });
});

test('10: author names can have 120 characters', () => {
  const name = 'x'.repeat(120);
  assert.equal(classify(`${name}: hola`).author, name);
  assert.equal(classify(`${name}x: hola`).author, null);
});

test('11: strips direction marks and the "~" of unsaved contacts', () => {
  const phone = '+52 55 1234 5678';
  assert.equal(classify(`\u202A${phone}\u202C: hola`).author, phone);
  for (const space of [' ', '\u00A0', '\u202F']) {
    assert.equal(classify(`${LRM}~${space}Pedro: hola`).author, 'Pedro');
    assert.equal(classify(`Ana añadió a ~${space}Pedro`).event?.who, 'Pedro');
  }
  assert.equal(classify(`\u202A${phone}\u202C salió del grupo`).event?.who, phone);
});

test('12: media words count only inside the file names WhatsApp makes', () => {
  const cases: [string, string][] = [
    ['Video guia.pdf (archivo adjunto)', 'media'],
    ['Photo album.pdf (file attached)', 'media'],
    ['Stickers para imprimir.pdf (archivo adjunto)', 'media'],
    ['clase-AUDIO-notas.pdf (archivo adjunto)', 'media'],
    ['<adjunto: 00000007-Informe 2-VIDEO-final.pdf>', 'media'],
    ['<adjunto: 00000042-PHOTO-2026-01-13-10-00-00.heic>', 'image'],
    ['<adjunto: 00000043-VIDEO-2026-01-13-10-00-00.mov>', 'video'],
    ['<adjunto: 00000044-AUDIO-2026-01-13-10-00-00.m4a>', 'audio'],
    ['<attached: 00000045-STICKER-2026-01-13-10-00-00.png>', 'sticker'],
    ['VID-20260113-WA0001.3gp (archivo adjunto)', 'video'],
    ['Video guia.mp4 (archivo adjunto)', 'video'],
  ];
  for (const [body, kind] of cases) assert.equal(ana(`${LRM}${body}`).kind, kind, body);
});

// Cases found in a real English iPhone export; the names and captions here are invented.
test('view-once messages belong to whoever sent them', () => {
  for (const verb of ['received', 'sent']) {
    const found = iphone(`You ${verb} a view once message. For added privacy, you can only open it on your phone.`, 'Ana');
    assert.deepEqual([found.author, found.kind, found.text, found.event], ['Ana', 'media', '', undefined]);
  }
});

test('a line with a name and nothing after it is still that person\'s message', () => {
  for (const rest of ['~:', 'Ana:', `Ana: ${LRM}`]) {
    const found = classify(rest);
    assert.deepEqual([found.kind, found.text], ['media', ''], JSON.stringify(rest));
    assert.notEqual(found.author, null);
  }
});

test('a caption before a marked "omitted" keeps the media kind', () => {
  const image = ana(`mira esto ${LRM}image omitted`);
  assert.deepEqual([image.kind, image.text], ['image', 'mira esto']);
  const video = ana(`jaja ${LRM}video omitted`);
  assert.deepEqual([video.kind, video.text], ['video', 'jaja']);
  assert.equal(ana('ayer puse image omitted').kind, 'text');
});
