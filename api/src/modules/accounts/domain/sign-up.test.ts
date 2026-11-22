import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSignUp, type SignUpInput } from './sign-up.ts';

const valid: SignUpInput = {
  name: 'Somchai',
  email: ' Somchai@Example.com ',
  password: 'Abcd123!',
  phoneCountry: 'TH',
  phoneNumber: '0812345678',
  acceptedPolicy: true,
};

test('[REQ-001][AC-1] complete input is valid and normalised', () => {
  const r = validateSignUp(valid);
  assert.ok(r.ok);
  assert.deepEqual(r.value, { name: 'Somchai', email: 'somchai@example.com', password: 'Abcd123!', phone: '+66812345678' });
});

test('[REQ-001][AC-5] each missing required field is reported', () => {
  for (const field of ['name', 'email', 'password', 'phoneNumber'] as const) {
    const r = validateSignUp({ ...valid, [field]: '' });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.fields[field], 'REQUIRED', field);
  }
});

test('[REQ-001][AC-5] not ticking the policy checkbox is rejected', () => {
  const r = validateSignUp({ ...valid, acceptedPolicy: false });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.fields.acceptedPolicy, 'POLICY_NOT_ACCEPTED');
});

test('[REQ-001][AC-5] all problems are reported together', () => {
  const r = validateSignUp({});
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.deepEqual(Object.keys(r.fields).sort(), ['acceptedPolicy', 'email', 'name', 'password', 'phoneNumber']);
  }
});

test('[REQ-001][AC-3] a password with a Thai letter or a space is reported as invalid characters', () => {
  for (const password of ['Abcd123!ก', 'Abcd 123!']) {
    const r = validateSignUp({ ...valid, password });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.fields.password, 'PASSWORD_INVALID_CHARACTERS', password);
  }
});

test('[REQ-001][AC-2] a weak password lists the failing checks', () => {
  const r = validateSignUp({ ...valid, password: 'abcdefg' });
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.fields.password, 'PASSWORD_RULES');
    assert.deepEqual(r.failedPasswordChecks, ['minLength', 'uppercase', 'digit', 'symbol']);
  }
});

test('[REQ-001][AC-4] an invalid phone for the chosen country is reported', () => {
  const r = validateSignUp({ ...valid, phoneNumber: '08123' });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.fields.phoneNumber, 'INVALID_PHONE');
});
