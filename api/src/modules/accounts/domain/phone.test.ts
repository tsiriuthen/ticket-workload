import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalisePhone } from './phone.ts';

test('[REQ-001][AC-4] a valid Thai mobile number is accepted and stored as E.164', () => {
  assert.equal(normalisePhone('TH', '081 234 5678'), '+66812345678');
  assert.equal(normalisePhone('TH', '0812345678'), '+66812345678');
});

test('[REQ-001][AC-4] a Thai number that is too short or too long is rejected', () => {
  assert.equal(normalisePhone('TH', '08123'), null);
  assert.equal(normalisePhone('TH', '081234567890123'), null);
});

test('[REQ-001][AC-4] a number valid for another chosen country is accepted', () => {
  assert.equal(normalisePhone('US', '(201) 555-0123'), '+12015550123');
  assert.equal(normalisePhone('JP', '090-1234-5678'), '+819012345678');
});

test('[REQ-001][AC-4] a number that belongs to a different country than the one chosen is rejected', () => {
  assert.equal(normalisePhone('TH', '+12015550123'), null);
});

test('[REQ-001] an unknown country code is rejected', () => {
  assert.equal(normalisePhone('XX', '0812345678'), null);
});
