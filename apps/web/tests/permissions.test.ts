import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CAPABILITY_PRESETS,
  CONTENT_MANAGER_CAPABILITIES,
  canCreateCourse,
  canEnrolStudents,
  canManageBlog,
  canManageCourseStaff,
  canManageUsers,
  canViewStudentProgress,
  hasGlobalCapability,
  matchCapabilityPreset,
  sanitizeCapabilityKeys,
  USER_ROLES,
  type UserRole,
  buildCapabilities,
} from "../src/lib/permissions";

/** Every role, so a new one cannot be added without deciding these answers. */
function forEachRole(run: (role: UserRole) => void) {
  for (const role of USER_ROLES) run(role);
}

describe("the permission matrix, as the UI reads it", () => {
  it("Manage users & assign roles — Admin only", () => {
    forEachRole((role) => assert.equal(canManageUsers(role), role === "admin"));
    forEachRole((role) => assert.equal(canManageCourseStaff(role), role === "admin"));
  });

  it("Create courses — Admin and Content Manager, and NOT as a ladder", () => {
    // An Instructor must never inherit course creation from sitting below a
    // Content Manager in some ordering.
    assert.equal(canCreateCourse("admin"), true);
    assert.equal(canCreateCourse("content_manager"), true);
    assert.equal(canCreateCourse("instructor"), false);
    assert.equal(canCreateCourse("student"), false);
  });

  it("Write / manage blog posts — Admin and Content Manager only", () => {
    assert.equal(canManageBlog("admin"), true);
    assert.equal(canManageBlog("content_manager"), true);
    // The blog is the platform's voice, not a course's — so however many
    // courses an instructor staffs, it is never theirs.
    assert.equal(canManageBlog("instructor"), false);
    assert.equal(canManageBlog("student"), false);
  });

  it("View student progress — Admin and Content Manager by role", () => {
    assert.equal(canViewStudentProgress("admin"), true);
    assert.equal(canViewStudentProgress("content_manager"), true);
    assert.equal(canViewStudentProgress("instructor"), false);
    assert.equal(canViewStudentProgress("student"), false);
  });

  it("offers the enrol control to an Admin only", () => {
    forEachRole((role) => assert.equal(canEnrolStudents(role), role === "admin"));
  });
});

describe("hasGlobalCapability", () => {
  it("gives an admin every key", () => {
    assert.equal(hasGlobalCapability("admin", "grading.manage"), true);
    assert.equal(hasGlobalCapability("admin", "curriculum.manage"), true);
  });

  it("gives a Content Manager the content keys and nothing else", () => {
    assert.equal(hasGlobalCapability("content_manager", "curriculum.manage"), true);
    assert.equal(hasGlobalCapability("content_manager", "course.settings"), true);
    assert.equal(hasGlobalCapability("content_manager", "grading.manage"), false);
    assert.equal(hasGlobalCapability("content_manager", "enrollments.manage"), false);
  });

  it("REFUSES an instructor when no staffed-capability union was supplied", () => {
    // The secure default: hiding a panel the backend would reject anyway beats
    // showing one whose every request 403s.
    assert.equal(hasGlobalCapability("instructor", "curriculum.manage", null), false);
  });

  it("admits an instructor holding the key on at least one course", () => {
    // The library is one shared pool, so one course is enough to reach it.
    const union = buildCapabilities(["curriculum.manage"]);
    assert.equal(hasGlobalCapability("instructor", "curriculum.manage", union), true);
    assert.equal(hasGlobalCapability("instructor", "grading.manage", union), false);
  });

  it("never admits a student, whatever union is passed", () => {
    const union = buildCapabilities(["curriculum.manage", "grading.manage"]);
    assert.equal(hasGlobalCapability("student", "curriculum.manage", union), false);
  });
});

describe("capability presets", () => {
  it("round-trips every non-custom preset through the sanitiser", () => {
    // The pill and the checkboxes read one object, so a preset that did not
    // match itself would show "Custom" the moment it was applied.
    for (const preset of CAPABILITY_PRESETS) {
      if (preset.id === "custom") continue;
      assert.equal(matchCapabilityPreset(sanitizeCapabilityKeys(preset.permissions)), preset.id);
    }
  });

  it("reports an off-preset set as custom", () => {
    assert.equal(matchCapabilityPreset(["payments.manage"]), "custom");
  });

  it("keeps the Content Manager's set free of people authority", () => {
    assert.ok(!CONTENT_MANAGER_CAPABILITIES.includes("grading.manage"));
    assert.ok(!CONTENT_MANAGER_CAPABILITIES.includes("enrollments.manage"));
  });
});
