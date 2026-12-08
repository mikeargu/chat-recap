import { crossAddresses } from './addresses.js';
import { crossNumbers } from './numbers.js';
import { crossAnnounced, crossDigitGroups, talksAboutCodes } from './secrets.js';
import { MARK, normalize } from './text.js';

export { MARK };

const KEYS: readonly RegExp[] = [
  /\b(?:sk|pk|rk|ghp|gho|ghs|ghu|ghr|github_pat|glpat|xox[abprs])[-_][A-Za-z0-9_-]{8,}/g,
  /\b(?:AKIA|ASIA|AIza)[A-Za-z0-9_-]{8,}/g,
  /\bSG\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
];
const PERSONAL_ID = /\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3,8}\b/gi;
const LONG_MIXED = /\b(?=[A-Za-z_-]{0,60}\d)(?=\d{0,60}[A-Za-z_-])[A-Za-z0-9_-]{20,}\b/g;

/** Looks at whole tokens: a pattern with a required dot would be quadratic on "eyJ-eyJ-...". */
const crossLoginTokens = (text: string): string =>
  text.replace(/[A-Za-z0-9_.-]+/g, token =>
    token.length > 14 && token.includes('eyJ') && token.includes('.') ? MARK : token,
  );

const crossKeys = (text: string): string =>
  KEYS.reduce((result, pattern) => result.replace(pattern, MARK), crossLoginTokens(text));

/**
 * Crosses out personal data and secrets, preferring to cross out too much. The result is
 * normalized and keeps its line breaks as "\n".
 * No filter is perfect; the person is told to read every card before posting.
 */
export function redact(text: string): string {
  const plain = normalize(text);
  // Order matters: announced secrets while their words are intact, addresses before numbers.
  const crossed = crossNumbers(crossAddresses(crossKeys(crossAnnounced(plain))).replace(PERSONAL_ID, MARK))
    .replace(LONG_MIXED, MARK);
  // Last, so that it cannot break up an address or an ID before its own rule sees it.
  return talksAboutCodes(plain) ? crossDigitGroups(crossed) : crossed;
}
