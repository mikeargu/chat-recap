/** Times are the wall clock of the export, stored as UTC, so every reading uses getUTC*. */

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const;

function hours(ms: number): string {
  const h = Math.floor(ms / HOUR);
  const min = Math.floor((ms % HOUR) / MINUTE);
  return min > 0 ? `${h} h ${min} min` : `${h} h`;
}

function days(ms: number): string {
  const d = Math.max(1, Math.round(ms / DAY));
  return d === 1 ? '1 día' : `${d} días`;
}

/** How long something took, the way a person would say it. */
export function duration(ms: number): string {
  if (ms < MINUTE) return `${Math.floor(ms / SECOND)} s`;
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min`;
  if (ms < DAY) return hours(ms);
  return days(ms);
}

/** A month by its number, 1 to 12. */
export const monthEs = (month: number): string => MONTHS[month - 1];

/** "25 de septiembre". */
export const dateEs = (at: number): string => {
  const date = new Date(at);
  return `${date.getUTCDate()} de ${monthEs(date.getUTCMonth() + 1)}`;
};

const twoDigits = (n: number): string => String(n).padStart(2, '0');

/** "16:05". */
export const timeEs = (at: number): string => {
  const date = new Date(at);
  return `${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())}`;
};

/** A number with thousands separators. */
export const num = (n: number): string => n.toLocaleString('es-MX');
