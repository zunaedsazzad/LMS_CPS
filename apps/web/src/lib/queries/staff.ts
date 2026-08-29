import "server-only";

import type { RequestViewer } from "@/lib/api";
import {
  buildCapabilities,
  sanitizeCapabilityKeys,
  type Capabilities,
  type CapabilityKey,
} from "@/lib/permissions";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

interface RawGrant {
  documentId: string;
  userId: string;
  permissions: unknown;
  course?: { documentId: string; name: string; slug: string } | null;
}

/**
 * The union of an instructor's capabilities across every course they staff.
 *
 * This is what gates the platform-level panels — the content and assessment
 * libraries are one shared pool, so holding `curriculum.manage` on any single
 * course is enough to reach them.
 */
export async function staffedCapabilityUnion(viewer: RequestViewer): Promise<Capabilities> {
  const response = await strapiFetch<StrapiResponse<RawGrant[]>>("/course-staffs", {
    query: {
      "filters[userId][$eq]": viewer.id,
      "fields[0]": "permissions",
      "pagination[pageSize]": 200,
    },
  });

  const union = new Set<CapabilityKey>();
  for (const grant of response.data) {
    for (const key of sanitizeCapabilityKeys(grant.permissions)) union.add(key);
  }
  return buildCapabilities(union);
}

export interface StaffGrant {
  documentId: string;
  userId: string;
  permissions: CapabilityKey[];
  courseDocumentId: string | null;
  courseName: string | null;
  courseSlug: string | null;
}

function toGrant(grant: RawGrant): StaffGrant {
  return {
    documentId: grant.documentId,
    userId: grant.userId,
    // Sanitised on the way OUT as well as in: a grant written before a key was
    // retired must not resurrect it.
    permissions: sanitizeCapabilityKeys(grant.permissions),
    courseDocumentId: grant.course?.documentId ?? null,
    courseName: grant.course?.name ?? null,
    courseSlug: grant.course?.slug ?? null,
  };
}

const GRANT_POPULATE = {
  "populate[course][fields][0]": "documentId",
  "populate[course][fields][1]": "name",
  "populate[course][fields][2]": "slug",
} as const;

export async function listStaffGrants(courseDocumentId?: string): Promise<StaffGrant[]> {
  const response = await strapiFetch<StrapiResponse<RawGrant[]>>("/course-staffs", {
    query: {
      ...(courseDocumentId
        ? { "filters[course][documentId][$eq]": courseDocumentId }
        : {}),
      ...GRANT_POPULATE,
      "pagination[pageSize]": 500,
    },
  });

  return response.data.map(toGrant);
}

export async function getStaffGrant(documentId: string): Promise<StaffGrant | null> {
  const response = await strapiFetch<StrapiResponse<RawGrant | null>>(
    `/course-staffs/${documentId}`,
    { query: { ...GRANT_POPULATE } },
  );
  return response.data ? toGrant(response.data) : null;
}

/**
 * Whether this person already staffs this course.
 *
 * There is no unique index on `(userId, course)`, so a second grant would
 * simply win or lose at random depending on which row `getCoursePermissions`
 * happens to read first — a capability set that changes between requests. This
 * check is what keeps one person to one grant per course.
 */
export async function findStaffGrant(
  userId: string,
  courseDocumentId: string,
): Promise<StaffGrant | null> {
  const response = await strapiFetch<StrapiResponse<RawGrant[]>>("/course-staffs", {
    query: {
      "filters[userId][$eq]": userId,
      "filters[course][documentId][$eq]": courseDocumentId,
      ...GRANT_POPULATE,
      "pagination[pageSize]": 1,
    },
  });
  const row = response.data[0];
  return row ? toGrant(row) : null;
}

export async function createStaffGrant(
  userId: string,
  courseDocumentId: string,
  permissions: CapabilityKey[],
): Promise<StaffGrant> {
  const response = await strapiFetch<StrapiResponse<RawGrant>>("/course-staffs", {
    method: "POST",
    body: { data: { userId, course: courseDocumentId, permissions } },
    query: { ...GRANT_POPULATE },
  });
  return toGrant(response.data);
}

export async function updateStaffGrant(
  documentId: string,
  permissions: CapabilityKey[],
): Promise<StaffGrant> {
  const response = await strapiFetch<StrapiResponse<RawGrant>>(
    `/course-staffs/${documentId}`,
    { method: "PUT", body: { data: { permissions } }, query: { ...GRANT_POPULATE } },
  );
  return toGrant(response.data);
}

export async function deleteStaffGrant(documentId: string): Promise<void> {
  await strapiFetch(`/course-staffs/${documentId}`, { method: "DELETE" });
}
