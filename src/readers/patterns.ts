import type { GroupEvent, Kind } from '../types.js';

// Everything here runs on text whose non-breaking spaces were turned into plain ones.

/** Its wording holds "added privacy", which would otherwise read as someone being added. */
export const VIEW_ONCE = /^you (?:received|sent) a view once message\.[^]*$/i;

export const OMITTED: readonly [Kind, RegExp][] = [
  ['media', VIEW_ONCE],
  ['audio', /^audio (omitido|omitted)$/i],
  ['sticker', /^sticker (omitido|omitted)$/i],
  ['image', /^(imagen omitida|image omitted)$/i],
  ['video', /^(video (omitido|omitted)|video note omitted|(videonota|nota de video) omitida)$/i],
  ['media', /^<(multimedia omitido|media omitted)>$|^(gif|documento|document|contact card) (omitido|omitted)$|^tarjeta de contacto omitida$/i],
];

/** An attachment tag or file name that opens the message. A name with spaces must end its line. */
export const ATTACHED =
  /^(?:<(?:adjunto|attached): (.+?)>|(\S+\.\w{2,5}) \((?:archivo adjunto|file attached)\)|([^\n]{1,200}?\.\w{2,5}) \((?:archivo adjunto|file attached)\)(?![^\n]))\s*/i;
/** An attachment tag that closes the message, after its caption. */
export const ATTACHED_LAST = /<(?:adjunto|attached): ([^<>\n]{1,200})>$/i;
/** iPhone lists a document as its name and size, then a marked "omitted". */
export const DOCUMENT_LINE = /\u200E(?:documento omitido|document omitted)$/i;

// The words count only in WhatsApp's own names, such as 00000042-PHOTO-2026-01-13-10-00-00.jpg.
export const FILE_KINDS: readonly [Kind, RegExp][] = [
  ['audio', /^\d+-AUDIO-|^PTT-|^AUD-|\.opus$/i],
  ['sticker', /^\d+-STICKER-|^STK-|\.webp$/i],
  ['image', /^\d+-PHOTO-|^IMG-|\.jpe?g$/i],
  ['video', /^\d+-VIDEO-|^VID-|\.mp4$/i],
];

export const DELETED =
  /^(se eliminó este mensaje|eliminaste este mensaje|un admin\.? eliminó este mensaje|this message was deleted( by admin [^\n]{1,120}?)?|you deleted this message)\.?$/i;
// No leading \s*: that made the search quadratic on long runs of spaces.
export const EDITED = /<(se editó este mensaje|this message was edited)\.?>$/i;

/** Notices that carry no event. Each must be the whole line, so a sentence using the words is kept. */
export const NOTICES: readonly RegExp[] = [
  /^(?:los )?(?:mensajes|llamadas)[^\n]{0,80}? cifrad[oa]s de extremo a extremo(?:[.,][^]*)?$/i,
  /^(?:your )?(?:messages|calls)[^\n]{0,80}? end-to-end encrypt(?:ed|ion)(?:[.,][^]*)?$/i,
  /^(?:creaste|[^:\n]{1,120}? creó) (?:el|este) grupo(?: ["“«].*["”»])?\.?$/i,
  /^(?:[^:\n]{1,120}? )?created (?:the |this )?group(?: ["“«].*["”»])?\.?$/i,
  /^(?:[^:\n]{1,120}? (?:cambió|eliminó)|cambiaste|eliminaste) (?:la descripción|el [ií]cono|la foto|la imagen) (?:del|de este) grupo\.?$/i,
  /^[^:\n]{1,120}? (?:changed|deleted|removed) (?:the group|this group['’]s|the group['’]s) (?:description|icon|photo)\.?$/i,
  /^(?:ahora|ya no) (?:eres|[^:\n]{1,120}? es) (?:un |una )?admin(?:istradora?)?\b\.?(?: del grupo)?\.?$/i,
  /^(?:you['’]re|you are|[^:\n]{1,120}? is) (?:now|no longer) an admin\.?$/i,
  /^(?:[^:\n]{1,120}? (?:turned (?:on|off) disappearing messages|(?:des)?activó los mensajes temporales)|(?:des)?activaste los mensajes temporales)(?:\.[^]*)?$/i,
  /^(?:your security code (?:with [^\n]{1,120}? )?changed|cambió tu código de seguridad con [^\n]{1,120}?|tu código de seguridad con [^\n]{1,120}? (?:cambió|ha cambiado))(?:\.[^]*)?$/i,
  /^(?:[^:\n]{1,120}? (?:pinned a message|fijó un mensaje)|fijaste un mensaje)\.?$/i,
  /^[^:\n]{1,120}? (?:changed (?:their |to a new )(?:phone )?number|cambió (?:de|su) número(?: de teléfono)?)(?: (?:to|a) [^.\n]{1,60})?(?:\.[^]*)?$/i,
  /^(?:(?:llamada|videollamada)(?: de (?:voz|video))?(?: grupal)? perdida|missed (?:group )?(?:voice |video )?call)(?:[.,][^]*)?$/i,
];

/** The would-be author of an Android notice that a ": " inside it cut in two. */
export const SPLIT_NOTICE =
  /^(?:creaste|[^"“«]{1,120}? creó) el grupo ["“«]|^[^"“«]{1,120}? created (?:the )?group ["“«]|^.{1,120}? (?:añadió a|agregó a|eliminó a|sacó a|added|removed) /i;

export const EVENTS: readonly [GroupEvent['type'], RegExp][] = [
  ['leave', /^(?:(Saliste)(?: del grupo)?|([^:]+?) salió(?: del grupo)?|([^:]+?) left)\.?$/di],
  ['join', /^(?:[^:]+? (?:añadió|agregó) a ([^:]+?)|(?:Añadiste|Agregaste) a ([^:]+?)|[^:]+? added ([^:]+?)|([^:]+?) fue (?:añadid|agregad)[oa]|([^:]+?) se unió[^:]*?|([^:]+?) joined[^:]*?)\.?$/di],
  ['remove', /^(?:[^:]+? (?:eliminó|sacó) a ([^:]+?)|(?:Eliminaste|Sacaste) a ([^:]+?)|[^:]+? removed ([^:]+?))\.?$/di],
];

export const RENAME =
  /^([^:]+?) (?:cambió el (?:asunto|nombre del grupo)(?: de .+?)? a|changed the (?:subject|group name)(?: from .+?)? to) ["“«](.+)["”»]\.?$/di;
