import { SECTION_LABELS, type Choice } from '../ai/choice.js';

const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);
const quotes = (total: number): string => `${total} ${total === 1 ? 'cita' : 'citas'}`;

export const unusedLine = (unused: readonly string[]): string =>
  `No se usó: ${unused.length > 0 ? `${unused.join('; ')}.` : 'nada.'}`;

/**
 * What was kept of the AI's choice and what was left out. It has no chat text, and the names are
 * the ones the AI saw (aliases), so the skill can pass it on without reading the saved file.
 */
export function choiceReport(choice: Choice, unused: readonly string[]): string[] {
  const lines = (['funniest', 'deep', 'drama'] as const).map(key => {
    const moment = choice[key];
    return `${capital(SECTION_LABELS[key])}: ${moment ? `sí, ${quotes(moment.quotes.length)}` : 'no'}`;
  });
  const given = choice.awards?.map(a => a.name);
  return [
    ...lines,
    `${capital(SECTION_LABELS.verdict)}: ${choice.verdict ? 'sí' : 'no'}`,
    `${capital(SECTION_LABELS.awards)}: ${given ? `sí, ${given.length} (${given.join(', ')})` : 'no'}`,
    unusedLine(unused),
  ];
}
