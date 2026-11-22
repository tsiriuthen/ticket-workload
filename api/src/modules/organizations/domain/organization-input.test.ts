import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseOrganizationName, validateOrganization } from './organization-input.ts';

test('[REQ-001][AC-14] case and inner spacing are kept, so they make different names', () => {
  assert.equal(normaliseOrganizationName('abc co'), 'abc co');
  assert.equal(normaliseOrganizationName('ABC  Co'), 'ABC  Co');
  assert.notEqual(normaliseOrganizationName('abc co'), normaliseOrganizationName('ABC Co'));
});

test('[REQ-001] spaces at both ends are removed (SA decision S2)', () => {
  assert.equal(normaliseOrganizationName(' ABC Co '), 'ABC Co');
  assert.equal(normaliseOrganizationName('  New Co'), 'New Co');
});

test('[REQ-001][AC-12] the description is optional', () => {
  const r = validateOrganization({ name: 'Acme', packageCode: 'sample-small' });
  assert.ok(r.ok);
  assert.equal(r.value.description, null);
});

test('[REQ-001] name and package are required', () => {
  const r = validateOrganization({ name: '   ', description: 'x' });
  assert.equal(r.ok, false);
  if (!r.ok) assert.deepEqual(r.fields, { name: 'REQUIRED', packageCode: 'REQUIRED' });
});
