import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redact } from '../src/ai/redact.js';

/** The message must be crossed out somewhere and none of the private pieces may survive. */
function gone(texts: readonly string[], secret: RegExp): void {
  for (const text of texts) {
    const result = redact(text);
    assert.match(result, /\[tachado\]/, JSON.stringify(text));
    assert.doesNotMatch(result, secret, `${JSON.stringify(text)} -> ${JSON.stringify(result)}`);
  }
}

test('crosses out numbers written with odd spaces, dashes and hidden marks', () => {
  gone([
    'cel +52\u00a033\u202f1234\u202f5678',
    'cel +1\u00a0(555)\u00a0123\u20114567',
    '@\u2068+52\u00a033\u202f1234\u202f5678\u2069 ven',
    '33  1234  5678', '33 - 1234 - 5678', '33/1234/5678', '33,1234,5678', '33 1234 / 5678',
    '33\u20131234\u20135678', '33\u20141234\u22125678', '33_1234_5678', '(33) 1234 5678',
    '33\u200e1234\u200e5678', '33\u200b1234\u20605678', '33\u200d1234\u200d5678', '33\t1234\t5678',
    '\uff13\uff13\uff11\uff12\uff13\uff14\uff15\uff16\uff17\uff18',
    '3\ufe0f\u20e33\ufe0f\u20e31234 5678',
    '33\n1234\n5678', '33\r\n1234\u20285678',
    '4111\n1111\n1111\n1111', '4111/1111/1111/1111', '4111 1111  1111 1111',
  ], /123|567|1111|\(33/);
});

test('crosses out everything after a password word', () => {
  gone([
    'contraseña gatito', 'la contraseña, gatito', 'contraseña -> gatito', 'contraseña - gatito',
    'la contraseña sería gatito', 'la contraseña era gatito', 'la contraseña nueva es gatito',
    'la contraseña va a ser gatito', 'contraseña del wifi es gatito', 'contraseña del netflix: gatito',
    'la contraseña de la compu es gatito', 'te paso la contraseña\ngatito', 'contrasenia: gatito',
    'contrasen\u0303a gatito', 'CONTRASEÑA gatito', 'contraséña gatito', 'mis contraseñas gatito',
    'password gatito', 'passwd gatito', 'pwd gatito', 'psw: gatito', 'mi nip gatito',
  ], /gatito/i);
});

test('crosses out after an ambiguous word when it reads like a secret', () => {
  gone([
    'la contra es gatito', 'la contra: gatito', 'la contra del wifi es gatito', 'el pass es gatito',
    'usuario ana pass gatito99', 'clave del wifi gatito99', 'clave: gatito', 'token=gatito',
    'la clave de la puerta es gatito', 'la clave del banco era gatito',
    'el pin de la tarjeta sería gatito', 'el token de acceso -> gatito',
    'el código de la caja es gatito', 'clave de mi cuenta is gatito', 'wifi: MiCasa / gatito',
  ], /gatito/i);
  gone([
    'la clave de la puerta es 4821', 'código de acceso 4821', 'el código para entrar es 4821',
    'la clave\n4821',
  ], /4821/);
});

test('crosses out verification codes and card endings', () => {
  gone([
    '483920 es tu código de WhatsApp', 'G-483920 is your Google verification code',
    'el codigo que te llegó es 483920', 'OTP 483920', '483-920', 'código de verificación 483 920',
    'el código 483 920', 'Tu código de WhatsApp: 483-920', 'co\u0301digo 483920',
    '483920 es tu code', 'pásame los 6 dígitos: 483920', '483\n920 es el código',
  ], /483|920/);
  gone(['cvv 123', 'el cvv es 123', 'vence 08/29 cvv: 123', 'termina en 123', 'terminación 123'], /123/);
});

test('crosses out spaced and spelled emails', () => {
  gone([
    'ana . b @ correo . com', 'ana arroba correo punto com', 'ana (arroba) gmail.com',
    'ana@correo', 'ana @gmail.com', 'ana@ gmail.com', 'ana[at]gmail[dot]com',
    'ana [at] correo [punto] com', 'ana_b arroba hotmail', 'ana.b88 en gmail',
    'a'.repeat(30) + '.' + 'b'.repeat(60) + '@correo.com',
  ], /ana|correo|gmail|hotmail|aaaa|bbbb/);
});

test('crosses out whole site addresses', () => {
  for (const address of [
    'youtu.be/abc123', 't.me/grupo', 'zoom.us/j/abc', 'mitienda.shop', 'SITIO.INFO/secreto',
    'mi.sitio.xyz/token?x=1', 'drive.tv', 'sitio.com.mx', 'sitio.edu.mx', 'drive.google.com/x',
    'pagina.gob.mx/ruta', 'algo.zzz/ruta', 'linktr.ee/ejemplo-recap', 'wa.me/000000000000', 'hola.me/ejemplo-recap',
    'sitio.co', 'sitio.us', 'sitio.link', 'sitio.page', 'sitio.site', 'sitio.online', 'sitio.store',
    'sitio.com:8080/x', 'instagram punto com',
  ]) assert.equal(redact(`mira ${address}`), 'mira [tachado]', address);
  gone(['http ://sitio.tv', '//drive.tv/privado', 'mira...sitio.com'], /sitio|drive/);
  gone(['https://x.com/a b?token=secreto'], /secreto|x\.com/);
});

test('crosses out keys and tokens completely', () => {
  gone([
    'api key prueba123', 'apikey: prueba123', 'Bearer prueba123',
    'glpat-abcdefgh12345678', 'SG.abcdefgh12345678.abcdefgh',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdefgh',
  ], /prueba|abc|eyJ|1234/);
});

test('keeps dates, prices and ordinary talk', () => {
  for (const text of [
    '12.10.2026 nos vemos',
    '2026-10-12 21:00',
    'el 12/10/2026',
    'del 12/10/2026 - 15/10/2026',
    'del 12/10/2026 10:00 - 13/10/2026 12:00',
    '(12.10.2026)',
    'son $12,345,678.00',
    'la clave es estudiar',
    'el código es muy limpio',
    'mi pin es de Pikachu',
    'el código de vestimenta es formal',
    'hola.me llamo Ana',
    'ok... como quieras',
    'te veo @ las 5',
    'qué pintura 👨\u200d👩\u200d👧 ❤\ufe0f',
  ]) assert.equal(redact(text), text, text);
});

test('turns every kind of line break into the same one', () => {
  assert.equal(redact('a\rb\r\nc\u2028d\u2029e\vf\fg\u0085h'), 'a\nb\nc\nd\ne\nf\ng\nh');
});

test('stays fast when spelled-out words are glued into long tokens', () => {
  for (const unit of ['1dot', '1punto', '1arroba', '1at', 'a1en', 'a1dot1.', '1punto_']) {
    const text = `${unit.repeat(40)} `.repeat(20);
    const started = Date.now();
    redact(text);
    assert.ok(Date.now() - started < 500, `slow on ${unit}`);
  }
});

test('stays linear on hostile text', () => {
  const size = 65_000;
  for (const unit of [
    ' ', '\t', 'eyJ-', 'eyJ.', 'a ', 'a.', 'a..', 'a-', 'a@', '1 ', '1  ', '1/', 'clave ', 'clave es ',
    'wifi ', 'arroba ', 'a arroba ', 'punto ', 'a . ', 'SG.', 'cvv ', '\u200d', '\u0301\u0316',
    '12.10.2026 ', '1.1.2026,', '(', '\n', 'a\n', 'código 1 ',
  ]) {
    const text = `a1${unit.repeat(Math.ceil(size / unit.length))}b`;
    const started = Date.now();
    redact(text);
    assert.ok(Date.now() - started < 500, `slow on ${JSON.stringify(unit)}`);
  }
});
