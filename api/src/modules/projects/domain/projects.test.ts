import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canArchive, canCreateProject, generatedCode, isDate, nextStatus, normaliseText, opensTasks, projectRights, startYear } from './projects.ts';

const employee = { active: true, admin: false, executive: false };
const executive = { active: true, admin: false, executive: true };
const admin = { active: true, admin: true, executive: false };
const project = { createdBy: 'x', ownerUserId: 'y', managerIds: ['pm'] };

test('[REQ-004][AC-2] executives and admins create projects; employees and inactive members do not', () => {
  assert.equal(canCreateProject(executive), true);
  assert.equal(canCreateProject(admin), true);
  assert.equal(canCreateProject(employee), false);
  assert.equal(canCreateProject({ ...admin, active: false }), false);
});

test('[REQ-004][AC-6] creator, owner and admin edit details and positions; other executives and managers do not', () => {
  assert.equal(projectRights(executive, project, 'x').editDetails, true); // creator
  assert.equal(projectRights(employee, project, 'y').editPositions, true); // owner
  assert.equal(projectRights(admin, project, 'someone').editDetails, true);
  assert.equal(projectRights(executive, project, 'other-exec').editDetails, false);
  assert.equal(projectRights(employee, project, 'pm').editDetails, false);
});

test('[REQ-004][AC-10] owner, managers, admins and executives change status and archive; employees do not', () => {
  for (const [access, user] of [[employee, 'y'], [employee, 'pm'], [admin, 'a'], [executive, 'e']] as const) {
    assert.equal(projectRights(access, project, user).changeStatus, true, user);
    assert.equal(projectRights(access, project, user).archive, true, user);
  }
  assert.equal(projectRights(employee, project, 'nobody').changeStatus, false);
  assert.equal(projectRights({ ...admin, active: false }, project, 'a').changeStatus, false);
});

test('[REQ-004][AC-11][AC-17] Publish, Hold and Close from any status; Reopen only from closed, to in development', () => {
  for (const s of ['IN_DEVELOPMENT', 'ACTIVE', 'ON_HOLD', 'CLOSED'] as const) {
    assert.equal(nextStatus(s, 'PUBLISH'), 'ACTIVE');
    assert.equal(nextStatus(s, 'HOLD'), 'ON_HOLD');
    assert.equal(nextStatus(s, 'CLOSE'), 'CLOSED');
  }
  assert.equal(nextStatus('CLOSED', 'REOPEN'), 'IN_DEVELOPMENT');
  assert.equal(nextStatus('ACTIVE', 'REOPEN'), null);
});

test('[REQ-004][AC-12] only closed, not archived projects can be archived', () => {
  assert.equal(canArchive('ACTIVE', false), false);
  assert.equal(canArchive('CLOSED', false), true);
  assert.equal(canArchive('CLOSED', true), false);
});

test('[REQ-004] new Tasks only in projects in development or active (BR-14a, used by REQ-005)', () => {
  assert.deepEqual(['IN_DEVELOPMENT', 'ACTIVE', 'ON_HOLD', 'CLOSED'].map((s) => opensTasks(s as never)), [true, true, false, false]);
});

test('[REQ-004][AC-1][AC-14][AC-16] generated code: org code, start-date year, four digits', () => {
  assert.equal(generatedCode('ABC', 2026, 1), 'ABC-2026-0001');
  assert.equal(generatedCode('XYZ', 2026, 3), 'XYZ-2026-0003');
  assert.equal(startYear('2027-01-05'), 2027);
});

test('[REQ-004][AC-4] names and typed codes are trimmed and otherwise kept exactly', () => {
  assert.equal(normaliseText('  ระบบ คลังสินค้า  '), 'ระบบ คลังสินค้า');
  assert.equal(normaliseText(5), '');
});

test('[REQ-004][AC-3] start dates are real calendar dates', () => {
  assert.equal(isDate('2026-02-28'), true);
  assert.equal(isDate('2026-02-30'), false);
  assert.equal(isDate('28/02/2026'), false);
});
