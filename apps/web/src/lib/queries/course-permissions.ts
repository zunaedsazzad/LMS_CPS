import "server-only";

import type { RequestViewer } from "@/lib/api";
import {
  ALL_CAPABILITIES,
  CONTENT_MANAGER_CAPABILITIES,
  NO_CAPABILITIES,
  buildCapabilities,
  sanitizeCapabilityKeys,
  type Capabilities,
} from "@/lib/permissions";
import { strapiFetch, StrapiError, type StrapiResponse } from "@/lib/strapi";

interface CourseAccessRow {
  documentId: string;
  privacy: "public" | "private";
  archivedAt: string | null;
  maximumStudents: number | null;
  enrolledStudentsCount: number;
  startDate: string | null;
  endDate: string | null;
  accessAfterEnd: boolean;
  enrollmentStartDate: string | null;
  enrollmentEndDate: string | null;
  progressStyle: "flexible" | "sequential";
}

export interface ResolvedCoursePermissions {
  found: boolean;
  course: CourseAccessRow | null;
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

const NOT_FOUND: ResolvedCoursePermissions = {
  found: false,
  course: null,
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

const ENROLLED_STATUSES = new Set(["active", "paused"]);

function withinWindow(start: string | null, end: string | null, now = Date.now()): boolean {
  if (start && now < new Date(start).getTime()) return false;
  if (end && now > new Date(end).getTime()) return false;
  return true;
}

/**
 * Resolves what a viewer may do to one course.
 *
 * A mirror of `apps/cms/src/lib/permissions.ts`, used by the web app's own
 * route handlers so a request is refused before it reaches Strapi — the CMS
 * still makes the authoritative decision on every call it receives.
 *
 * The order is the rule:
 *
 *  1. No course -> not found. A private course must not confirm its existence.
 *  2. Admin and Content Manager SHORT-CIRCUIT: they hold their capabilities by
 *     role, so no staff or enrollment query is issued for them at all.
 *  3. Only an instructor resolves a staff grant, and an instructor NEVER
 *     resolves an enrollment — teaching staff are not learners.
 */
export async function resolveCoursePermissions(
  viewer: RequestViewer,
  courseDocumentId: string,
): Promise<ResolvedCoursePermissions> {
  let course: CourseAccessRow | null = null;

  try {
    const response = await strapiFetch<StrapiResponse<CourseAccessRow>>(
      `/courses/${courseDocumentId}`,
      {
        query: {
          "fields[0]": "privacy",
          "fields[1]": "archivedAt",
          "fields[2]": "maximumStudents",
          "fields[3]": "enrolledStudentsCount",
          "fields[4]": "startDate",
          "fields[5]": "endDate",
          "fields[6]": "accessAfterEnd",
          "fields[7]": "enrollmentStartDate",
          "fields[8]": "enrollmentEndDate",
          "fields[9]": "progressStyle",
        },
      },
    );
    course = response.data;
  } catch (error) {
    if (error instanceof StrapiError && error.status === 404) return NOT_FOUND;
    throw error;
  }

  if (!course) return NOT_FOUND;

  const base = { found: true, course, isEnrolled: false, enrollmentStatus: null };

  if (viewer.role === "admin") {
    return {
      ...base,
      isAdmin: true,
      isContentManager: false,
      isAssignedInstructor: false,
      isCourseStaff: true,
      hasValidAccess: true,
      canEnroll: false,
      capabilities: ALL_CAPABILITIES,
    };
  }

  if (viewer.role === "content_manager") {
    return {
      ...base,
      isAdmin: false,
      isContentManager: true,
      isAssignedInstructor: false,
      // Staff for visibility — they see hidden items and the whole curriculum —
      // but only the content capabilities are actually granted.
      isCourseStaff: true,
      hasValidAccess: true,
      canEnroll: false,
      capabilities: buildCapabilities(CONTENT_MANAGER_CAPABILITIES),
    };
  }

  if (viewer.role === "instructor") {
    const grants = await strapiFetch<StrapiResponse<{ permissions: unknown }[]>>("/course-staffs", {
      query: {
        "filters[userId][$eq]": viewer.id,
        "filters[course][documentId][$eq]": courseDocumentId,
        "fields[0]": "permissions",
        "pagination[pageSize]": 1,
      },
    });

    const grant = grants.data[0];
    const assigned = Boolean(grant);

    return {
      ...base,
      isAdmin: false,
      isContentManager: false,
      isAssignedInstructor: assigned,
      isCourseStaff: assigned,
      hasValidAccess: assigned,
      canEnroll: false,
      capabilities: assigned
        ? buildCapabilities(sanitizeCapabilityKeys(grant?.permissions))
        : NO_CAPABILITIES,
    };
  }

  const enrollments = await strapiFetch<StrapiResponse<{ status: string }[]>>(
    "/course-enrollments",
    {
      query: {
        "filters[userId][$eq]": viewer.id,
        "filters[courseDocumentId][$eq]": courseDocumentId,
        "fields[0]": "status",
        sort: "createdAt:desc",
        "pagination[pageSize]": 1,
      },
    },
  );

  const status = enrollments.data[0]?.status ?? null;
  const isEnrolled = Boolean(status && ENROLLED_STATUSES.has(status));
  // Paused is on the roster but not admitted: `isEnrolled` stays true so the UI
  // can explain the state, while access is withheld.
  const hasValidAccess = status === "active";

  const hasSpace =
    !course.maximumStudents ||
    course.maximumStudents <= 0 ||
    course.enrolledStudentsCount < course.maximumStudents;

  return {
    found: true,
    course,
    isAdmin: false,
    isContentManager: false,
    isAssignedInstructor: false,
    isCourseStaff: false,
    isEnrolled,
    enrollmentStatus: status,
    hasValidAccess,
    canEnroll:
      !isEnrolled &&
      course.privacy === "public" &&
      !course.archivedAt &&
      hasSpace &&
      withinWindow(course.enrollmentStartDate, course.enrollmentEndDate),
    capabilities: NO_CAPABILITIES,
  };
}
