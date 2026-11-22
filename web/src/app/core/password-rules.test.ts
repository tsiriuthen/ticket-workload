import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPassword } from './password-rules.ts';

test('[REQ-001][AC-2] checklist for "abcdefg": only lowercase passes', () => {
  assert.deepEqual(checkPassword('abcdefg').checks, { minLength: false, uppercase: false, lowercase: true, digit: false, symbol: false });
});

test('[REQ-001][AC-3] Thai letters and spaces are invalid characters', () => {
  assert.equal(checkPassword('Abcd123!ก').hasInvalidCharacters, true);
  assert.equal(checkPassword('Abcd 123!').hasInvalidCharacters, true);
  assert.equal(checkPassword('Abcd123!').valid, true);
});
