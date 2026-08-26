import { errors } from '@strapi/utils';
import type { Core } from '@strapi/strapi';
import type { Context } from 'koa';

import type { CapabilityKey, UserRole } from './capabilities';
import {
  getCoursePermissions,
  hasGlobalCapability,
  type CoursePermissions,
  type Viewer,
} from './permissions';

const { UnauthorizedError, ForbiddenError, NotFoundError, ValidationError } = errors;

/**
 * The credentials the auth strategy attached, or null for an anonymous caller.
 *
 * Deliberately read from `ctx.state.betterAuth` rather than `ctx.state.user` —
 * Strapi plugins expect the latter to be a users-permissions entity.
 */
export function getViewer(ctx: Context): Viewer | null {
  return (ctx.state.betterAuth as Viewer | undefined) ?? null;
}

export function requireViewer(ctx: Context): Viewer {
  const viewer = getViewer(ctx);
  if (!viewer) throw new UnauthorizedError('Authentication required');
  return viewer;
}

/** Highest first — each role implies the ones below it for floor checks. */
const ROLE_RANK: Record<UserRole, number> = {
  admin: 4,
  content_manager: 3,
  instructor: 2,
  student: 1,
};

export function requireRole(ctx: Context, floor: UserRole): Viewer {
  const viewer = requireViewer(ctx);
  if (ROLE_RANK[viewer.role] < ROLE_RANK[floor]) {
    throw new ForbiddenError(`Requires the ${floor} role`);
  }
  return viewer;
}

/**
 * Exactly one of these roles. Use this rather than `requireRole` whenever the
 * roles are not a ladder — a Content Manager outranks an Instructor for content
 * but must never inherit grading or roster powers from them.
 */
export function requireOneOfRoles(ctx: Context, roles: UserRole[]): Viewer {
  const viewer = requireViewer(ctx);
  if (!roles.includes(viewer.role)) {
    throw new ForbiddenError(`Requires one of: ${roles.join(', ')}`);
  }
  return viewer;
}

export function requireAdmin(ctx: Context): Viewer {
  const viewer = requireViewer(ctx);
  if (viewer.role !== 'admin') throw new ForbiddenError('Requires the admin role');
  return viewer;
}

/**
 * Platform-level capability, for the content and assessment libraries.
 *
 * Passes for an admin always, for a content manager holding the key by role,
 * and for an instructor holding it on at least one staffed course.
 */
export async function requireGlobalCapability(
  strapi: Core.Strapi,
  ctx: Context,
  capability: CapabilityKey
): Promise<Viewer> {
  const viewer = requireViewer(ctx);
  if (!(await hasGlobalCapability(strapi, viewer, capability))) {
    throw new ForbiddenError(`Requires the "${capability}" capability`);
  }
  return viewer;
}

export type CourseGuardLevel = 'staff' | 'access' | 'enrolled';

/**
 * Resolves permissions for the named course and enforces one gate.
 *
 * A missing course is a 404 whether or not it exists, which is deliberate: a
 * private course must not confirm its own existence to an outsider.
 */
export async function requireCourse(
  strapi: Core.Strapi,
  ctx: Context,
  courseDocumentId: string | undefined,
  level: CourseGuardLevel
): Promise<CoursePermissions> {
  if (!courseDocumentId) throw new ValidationError('A course id is required');

  const viewer = requireViewer(ctx);
  const permissions = await getCoursePermissions(strapi, viewer, courseDocumentId);

  const passes =
    level === 'staff'
      ? permissions.isCourseStaff
      : level === 'enrolled'
        ? permissions.isEnrolled
        : permissions.hasValidAccess;

  if (!passes) throw new ForbiddenError('You do not have access to this course');
  return permissions;
}

export async function requireCourseCapability(
  strapi: Core.Strapi,
  ctx: Context,
  courseDocumentId: string | undefined,
  capability: CapabilityKey
): Promise<CoursePermissions> {
  if (!courseDocumentId) throw new ValidationError('A course id is required');

  const viewer = requireViewer(ctx);
  const permissions = await getCoursePermissions(strapi, viewer, courseDocumentId);

  if (!permissions.capabilities[capability]) {
    throw new ForbiddenError(`Requires the "${capability}" capability on this course`);
  }
  return permissions;
}

/**
 * Asserts a lesson belongs to the course the caller was authorised against.
 *
 * ⚠️ **Call this before reading the request body, in every item route.**
 *
 * A capability proves the caller manages `courseId`. It says nothing whatever
 * about `lessonId`. There is no composite foreign key tying a lesson to a
 * course, so this check is the only thing standing between a well-formed
 * request and an item inserted into someone else's lesson — where it would then
 * render on their course page.
 */
export async function bindLessonToCourse(
  strapi: Core.Strapi,
  lessonDocumentId: string,
  courseDocumentId: string
): Promise<void> {
  const lesson = await strapi.documents('api::lesson.lesson').findOne({
    documentId: lessonDocumentId,
    fields: ['id'],
    populate: { course: { fields: ['documentId'] } },
  });

  const owner = (lesson as { course?: { documentId?: string } } | null)?.course?.documentId;
  if (!lesson || owner !== courseDocumentId) {
    throw new NotFoundError('Lesson not found in this course');
  }
}
