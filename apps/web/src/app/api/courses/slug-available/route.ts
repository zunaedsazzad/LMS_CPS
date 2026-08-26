import type { NextRequest } from "next/server";

import { requireViewer, respond } from "@/lib/api";
import { canCreateCourse } from "@/lib/permissions";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";
import { slugify } from "@/lib/utils";

/**
 * Live slug availability for the create and edit forms.
 *
 * `excludeId` is what makes this usable while editing: without it a course
 * always collides with itself and the form reports its own URL as taken.
 *
 * The answer is advisory. The create handler re-checks and can still return
 * 409 — two people typing the same slug at once both see "available" here, and
 * only the write can decide between them.
 */
export async function GET(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canCreateCourse(viewer.role)) return { available: false, slug: "" };

    const params = request.nextUrl.searchParams;
    const slug = slugify(params.get("slug") ?? "");
    const excludeId = params.get("excludeId");

    if (!slug) return { available: false, slug: "", reason: "empty" as const };

    const response = await strapiFetch<StrapiResponse<{ documentId: string }[]>>("/courses", {
      query: {
        "filters[slug][$eq]": slug,
        "fields[0]": "documentId",
        "pagination[pageSize]": 1,
      },
    });

    const match = response.data[0];
    return {
      slug,
      available: !match || match.documentId === excludeId,
    };
  });
}
