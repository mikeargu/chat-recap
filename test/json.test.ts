import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shortText } from '../src/ai/json.js';

test('text with nothing visible is empty', () => {
  for (const hidden of ['\u200D', '\u200D\uFE0F', '\u3164', '\u2800', ' \u200B ', '\u0301', '\u{E0020}']) {
    assert.equal(shortText(hidden, 40), '', JSON.stringify(hidden));
  }
  assert.equal(shortText('\u200D'.repeat(50), 40), '');
  assert.equal(shortText('\u200DHola', 40), 'Hola');
  assert.equal(shortText('\u{1F600}', 40), '\u{1F600}');
});
