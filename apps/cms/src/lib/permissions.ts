import type { Core } from '@strapi/strapi';

import {
  ALL_CAPABILITIES,
  CONTENT_MANAGER_CAPABILITIES,
  CONTENT_MANAGER_CAPABILITY_SET,
  NO_CAPABILITIES,
  buildCapabilities,
  sanitizeCapabilityKeys,
  type CapabilityKey,
  type Capabilities,
  type UserRole,
} from './capabilities';

export interface Viewer {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
}

export interface CoursePermissions {
  userId: string | null;
  courseDocumentId: string;
  role: UserRole | null;
  isAdmin: boolean;
  isContentManager: boolean;
  isAssignedInstructor: boolean;
  isCourseStaff: boolean;
  isEnrolled: boolean;
  enrollmentStatus: string | null;
  hasValidAccess: boolean;
  canEnroll: boolean;
  capabilities: Capabilities;
}

/** Statuses that count as being on the roster at all. */
const ENROLLED_STATUSES = new Set(['active', 'paused']);

export function anonymousCoursePermissions(courseDocumentId: string): CoursePermissions {
  return {
    userId: null,
    courseDocumentId,
    role: null,
    isAdmin: false,
    isContentManager: false,
    isAssignedInstructor: false,
    isCourseStaff: false,
    isEnrolled: false,
    enrollmentStatus: null,
    hasValidAccess: false,
    canEnroll: false,
    capabilities: NO_CAPABILITIES,
  };
}

export interface CourseAccessRow {
  documentId: string;
  privacy: 'public' | 'private';
  archivedAt: string | Date | null;
  maximumStudents: number | null;
  enrolledStudentsCount: number;
  startDate: string | Date | null;
  endDate: string | Date | null;
  accessAfterEnd: boolean;
  enrollmentStartDate: string | Date | null;
  enrollmentEndDate: string | Date | null;
  progressStyle: 'flexible' | 'sequential';
}

function toTime(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

export function isWithinEnrollmentWindow(
  start: string | Date | null,
  end: string | Date | null,
  now = Date.now()
): boolean {
  const from = toTime(start);
  const to = toTime(end);
  if (from !== null && now < from) return false;
  if (to !== null && now > to) return false;
  return true;
}

/**
 * Resolves everything a viewer may do to one course.
 *
 * The order below IS the rule, and each step exists for a reason:
 *
 *  1. No viewer  -> anonymous. Nothing else is queried.
 *  2. No course  -> anonymous, so a bad id 404s before any handler runs.
 *  3. Admin and Content Manager SHORT-CIRCUIT. No staff or enrollment query is
 *     issued for them at all — they hold their capabilities by role, and asking
 *     the database whether an admin is enrolled is both wasted work and a
 *     chance to get the answer wrong.
 *  4. Only an INSTRUCTOR resolves a staff grant, and an instructor NEVER
 *     resolves an enrollment: teaching staff are not learners, and letting a
 *     stale enrollment row grant them access would route them down the student
 *     path on their own course.
 */
export async function getCoursePermissions(
  strapi: Core.Strapi,
  viewer: Viewer | null,
  courseDocumentId: string
): Promise<CoursePermissions> {
  if (!viewer) return anonymousCoursePermissions(courseDocumentId);

  const course = (await strapi.documents('api::course.course').findOne({
    documentId: courseDocumentId,
    fields: [
      'privacy',
      'archivedAt',
      'maximumStudents',
      'enrolledStudentsCount',
      'enrollmentStartDate',
      'enrollmentEndDate',
    ],
  })) as CourseAccessRow | null;

  if (!course) return anonymousCoursePermissions(courseDocumentId);

  const base = {
    userId: viewer.id,
    courseDocumentId,
    role: viewer.role,
  };

  if (viewer.role === 'admin') {
    return {
      ...base,
      isAdmin: true,
      isContentManager: false,
      isAssignedInstructor: false,
      isCourseStaff: true,
      isEnrolled: false,
      enrollmentStatus: null,
      hasValidAccess: true,
      canEnroll: false,
      capabilities: ALL_CAPABILITIES,
    };
  }

  if (viewer.role === 'content_manager') {
    return {
      ...base,
      isAdmin: false,
      isContentManager: true,
      isAssignedInstructor: false,
      // Staff for visibility purposes — they see hidden items and the whole
      // curriculum — but only the content capabilities are actually granted.
      isCourseStaff: true,
      isEnrolled: false,
      enrollmentStatus: null,
      hasValidAccess: true,
      canEnroll: false,
      capabilities: CONTENT_MANAGER_CAPABILITY_SET,
    };
  }

  if (viewer.role === 'instructor') {
    const grants = await strapi.documents('api::course-staff.course-staff').findMany({
      filters: { userId: viewer.id, course: { documentId: courseDocumentId } },
      fields: ['permissions'],
      limit: 1,
    });

    const grant = grants.at(0) as { permissions?: unknown } | undefined;
    const isAssignedInstructor = Boolean(grant);

    return {
      ...base,
      isAdmin: false,
      isContentManager: false,
      isAssignedInstructor,
      isCourseStaff: isAssignedInstructor,
      isEnrolled: false,
      enrollmentStatus: null,
      hasValidAccess: isAssignedInstructor,
      canEnroll: false,
      capabilities: isAssignedInstructor
        ? buildCapabilities(sanitizeCapabilityKeys(grant?.permissions))
        : NO_CAPABILITIES,
    };
  }

  // Student.
  const enrollments = await strapi.documents('api::course-enrollment.course-enrollment').findMany({
    filters: { userId: viewer.id, course: { documentId: courseDocumentId } },
    fields: ['status'],
    sort: 'createdAt:desc',
    limit: 1,
  });

  const enrollment = enrollments.at(0) as { status?: string } | undefined;
  const enrollmentStatus = enrollment?.status ?? null;
  const isEnrolled = Boolean(enrollmentStatus && ENROLLED_STATUSES.has(enrollmentStatus));
  // Paused is on the roster but not admitted: `isEnrolled` stays true so the UI
  // can explain the state, while access is withheld.
  const hasValidAccess = enrollmentStatus === 'active';

  const hasSpace =
    !course.maximumStudents ||
    course.maximumStudents <= 0 ||
    course.enrolledStudentsCount < course.maximumStudents;

  return {
    ...base,
    isAdmin: false,
    isContentManager: false,
    isAssignedInstructor: false,
    isCourseStaff: false,
    isEnrolled,
    enrollmentStatus,
    hasValidAccess,
    canEnroll:
      !isEnrolled &&
      course.privacy === 'public' &&
      !course.archivedAt &&
      hasSpace &&
      isWithinEnrollmentWindow(course.enrollmentStartDate, course.enrollmentEndDate),
    capabilities: NO_CAPABILITIES,
  };
}

/**
 * Platform-wide capability check, for resources that are not course-scoped —
 * the content and assessment libraries.
 *
 * An instructor passes when they hold the key on AT LEAST ONE course they
 * staff, because the library is a single shared pool rather than a per-course
 * one. An instructor with `curriculum.manage` on any course can therefore see
 * every file; that is the intended design, and the reason learners are kept off
 * these routes entirely.
 */
export async function hasGlobalCapability(
  strapi: Core.Strapi,
  viewer: Viewer | null,
  capability: CapabilityKey
): Promise<boolean> {
  if (!viewer) return false;
  if (viewer.role === 'admin') return true;
  if (viewer.role === 'content_manager') return CONTENT_MANAGER_CAPABILITIES.includes(capability);
  if (viewer.role !== 'instructor') return false;

  const grants = await strapi.documents('api::course-staff.course-staff').findMany({
    filters: { userId: viewer.id },
    fields: ['permissions'],
    limit: 200,
  });

  return grants.some((grant) =>
    sanitizeCapabilityKeys((grant as { permissions?: unknown }).permissions).includes(capability)
  );
}

/**
 * The course ids an instructor staffs with a given capability.
 *
 * Used to scope list queries: a grading panel must list only what they can
 * grade, not everything they staff.
 */
export async function staffedCourseIds(
  strapi: Core.Strapi,
  viewer: Viewer,
  capability?: CapabilityKey
): Promise<string[]> {
  const grants = await strapi.documents('api::course-staff.course-staff').findMany({
    filters: { userId: viewer.id },
    fields: ['permissions'],
    populate: { course: { fields: ['documentId'] } },
    limit: 500,
  });

  return grants
    .filter((grant) => {
      if (!capability) return true;
      return sanitizeCapabilityKeys((grant as { permissions?: unknown }).permissions).includes(
        capability
      );
    })
    .map((grant) => (grant as { course?: { documentId?: string } }).course?.documentId)
    .filter((id): id is string => Boolean(id));
}

/** A predicate that is false for every row. `documentId` is never null. */
const NEVER_MATCHES = { documentId: { $null: true } } as const;

/**
 * A filter narrowing a course-scoped collection to what this viewer manages, or
 * `null` when they manage everything.
 *
 * Curriculum routes are gated by `can-author-content`, which is a PLATFORM
 * check — it proves the caller authors content *somewhere*. Every mutating
 * handler follows it with a per-course capability check, but the generated
 * `find` / `findOne` have no such follow-up, so without this an instructor
 * staffing one course could list every other course's lessons and items,
 * including the hidden ones and their file URLs.
 *
 * Admins and Content Managers hold their capabilities on every course, so they
 * are not narrowed. Students never reach these routes at all.
 */
export async function managedCourseFilter(
  strapi: Core.Strapi,
  viewer: Viewer | null
): Promise<Record<string, unknown> | null> {
  if (!viewer) return NEVER_MATCHES;
  if (viewer.role === 'admin' || viewer.role === 'content_manager') return null;
  if (viewer.role !== 'instructor') return NEVER_MATCHES;

  const ids = await staffedCourseIds(strapi, viewer, 'curriculum.manage');
  // Strapi silently DROPS an empty `$in` and would list everything, so the
  // no-courses case needs a predicate that is false rather than absent.
  if (ids.length === 0) return NEVER_MATCHES;
  return { course: { documentId: { $in: ids } } };
}

/**
 * The courses this learner is on, whatever the enrollment's state.
 *
 * Deliberately not filtered to `active`: a paused learner is still on the
 * roster and must keep seeing the course exists, or the UI has no way to
 * explain why they cannot open it.
 */
export async function enrolledCourseIds(
  strapi: Core.Strapi,
  userId: string
): Promise<string[]> {
  const rows = await strapi.documents('api::course-enrollment.course-enrollment').findMany({
    filters: { userId, status: { $ne: 'removed' } },
    fields: ['courseDocumentId'],
    limit: 500,
  });

  return rows
    .map((row) => (row as { courseDocumentId?: string }).courseDocumentId)
    .filter((id): id is string => Boolean(id));
}

/** The union of an instructor's capabilities across every course they staff. */
export async function staffedCapabilityUnion(
  strapi: Core.Strapi,
  viewer: Viewer
): Promise<Capabilities> {
  if (viewer.role === 'admin') return ALL_CAPABILITIES;
  if (viewer.role === 'content_manager') return CONTENT_MANAGER_CAPABILITY_SET;
  if (viewer.role !== 'instructor') return NO_CAPABILITIES;

  const grants = await strapi.documents('api::course-staff.course-staff').findMany({
    filters: { userId: viewer.id },
    fields: ['permissions'],
    limit: 500,
  });

  const union = new Set<CapabilityKey>();
  for (const grant of grants) {
    for (const key of sanitizeCapabilityKeys((grant as { permissions?: unknown }).permissions)) {
      union.add(key);
    }
  }
  return buildCapabilities(union);
}
