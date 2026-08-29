import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ALL_CAPABILITIES,
  CAPABILITY_KEYS,
  CONTENT_MANAGER_CAPABILITIES,
  DEFAULT_STAFF_CAPABILITIES,
  canViewStudentProgress,
  coerceRole,
  sanitizeCapabilityKeys,
} from '../src/lib/capabilities';

describe('sanitizeCapabilityKeys', () => {
  it('drops unknown keys', () => {
    assert.deepEqual(sanitizeCapabilityKeys(['grading.manage', 'totally.made.up']), [
      'grading.manage',
    ]);
  });

  it('de-duplicates', () => {
    assert.deepEqual(sanitizeCapabilityKeys(['grading.manage', 'grading.manage']), [
      'grading.manage',
    ]);
  });

  it('returns canonical catalogue order however the input was ordered', () => {
    // The order is what makes two grants comparable — `matchCapabilityPreset`
    // joins and compares strings.
    assert.deepEqual(
      sanitizeCapabilityKeys(['course.settings', 'curriculum.manage', 'grading.manage']),
      ['curriculum.manage', 'grading.manage', 'course.settings'],
    );
  });

  it('returns an empty list for anything that is not an array', () => {
    assert.deepEqual(sanitizeCapabilityKeys('grading.manage'), []);
    assert.deepEqual(sanitizeCapabilityKeys(null), []);
    assert.deepEqual(sanitizeCapabilityKeys({ 0: 'grading.manage' }), []);
  });
});

describe('roles', () => {
  it('degrades an unrecognised role to student rather than throwing', () => {
    // The claim came from a token we signed, so a strange value means our own
    // data drifted — a 500 would take the app down for one bad row.
    assert.equal(coerceRole('wizard'), 'student');
    assert.equal(coerceRole(undefined), 'student');
    assert.equal(coerceRole('admin'), 'admin');
  });

  it('lets Admins and Content Managers read progress, and nobody else by role', () => {
    assert.equal(canViewStudentProgress('admin'), true);
    assert.equal(canViewStudentProgress('content_manager'), true);
    // An instructor's answer is not role-shaped — it depends on the course.
    assert.equal(canViewStudentProgress('instructor'), false);
    assert.equal(canViewStudentProgress('student'), false);
  });

  it('gives a Content Manager content authority WITHOUT people authority', () => {
    // The load-bearing part of the role. Adding `grading.manage` here would
    // hand them marking, result publication and the roster's write paths.
    assert.ok(CONTENT_MANAGER_CAPABILITIES.includes('curriculum.manage'));
    assert.ok(CONTENT_MANAGER_CAPABILITIES.includes('course.settings'));
    assert.ok(!CONTENT_MANAGER_CAPABILITIES.includes('grading.manage'));
    assert.ok(!CONTENT_MANAGER_CAPABILITIES.includes('enrollments.manage'));
  });

  it('gives an admin every key in the catalogue', () => {
    for (const key of CAPABILITY_KEYS) assert.equal(ALL_CAPABILITIES[key], true);
  });

  it("keeps the default staff preset clear of the roster and the course's settings", () => {
    assert.ok(!DEFAULT_STAFF_CAPABILITIES.includes('enrollments.manage'));
    assert.ok(!DEFAULT_STAFF_CAPABILITIES.includes('course.settings'));
  });
});
