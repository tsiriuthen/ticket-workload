import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPassword } from './password-rules.ts';

test('[REQ-001][AC-2] "abcdefg" passes only the lowercase check', () => {
  const r = checkPassword('abcdefg');
  assert.deepEqual(r.checks, { minLength: false, uppercase: false, lowercase: true, digit: false, symbol: false });
  assert.equal(r.valid, false);
});

test('[REQ-001][AC-2] each added character type turns its check on', () => {
  assert.equal(checkPassword('abcdefgh').checks.minLength, true);
  assert.equal(checkPassword('Abcdefg').checks.uppercase, true);
  assert.equal(checkPassword('abcdefg1').checks.digit, true);
  assert.equal(checkPassword('abcdefg!').checks.symbol, true);
});

test('[REQ-001][AC-2] a password meeting every rule is valid', () => {
  const r = checkPassword('Abcd123!');
  assert.equal(r.valid, true);
  assert.equal(r.hasInvalidCharacters, false);
});

test('[REQ-001][AC-3] a Thai letter is not allowed', () => {
  const r = checkPassword('Abcd123!ก');
  assert.equal(r.hasInvalidCharacters, true);
  assert.equal(r.valid, false);
});

test('[REQ-001][AC-3] a space is not allowed', () => {
  const r = checkPassword('Abcd 123!');
  assert.equal(r.hasInvalidCharacters, true);
  assert.equal(r.valid, false);
});

test('[REQ-001] every symbol on an English keyboard counts as a symbol (R7-Q8)', () => {
  for (const s of '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~') {
    const r = checkPassword(`Abcd123${s}`);
    assert.equal(r.checks.symbol, true, `symbol ${s}`);
    assert.equal(r.valid, true, `password with ${s}`);
  }
});

test('[REQ-001] letters from other languages and full-width characters are not allowed', () => {
  for (const pw of ['Abcd123!é', 'Abcd123!Ä', 'Abcd123！', 'Abcd123!\t']) {
    assert.equal(checkPassword(pw).hasInvalidCharacters, true, pw);
  }
});
