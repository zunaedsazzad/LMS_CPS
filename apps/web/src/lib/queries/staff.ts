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

export async function listStaffGrants(courseDocumentId?: string): Promise<StaffGrant[]> {
  const response = await strapiFetch<StrapiResponse<RawGrant[]>>("/course-staffs", {
    query: {
      ...(courseDocumentId
        ? { "filters[course][documentId][$eq]": courseDocumentId }
        : {}),
      "populate[course][fields][0]": "name",
      "populate[course][fields][1]": "slug",
      "pagination[pageSize]": 200,
    },
  });

  return response.data.map((grant) => ({
    documentId: grant.documentId,
    userId: grant.userId,
    // Sanitised on the way OUT as well as in: a grant written before a key was
    // retired must not resurrect it.
    permissions: sanitizeCapabilityKeys(grant.permissions),
    courseDocumentId: grant.course?.documentId ?? null,
    courseName: grant.course?.name ?? null,
    courseSlug: grant.course?.slug ?? null,
  }));
}
