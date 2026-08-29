import type { NextRequest } from "next/server";

import { badRequest, readSearch, respond } from "@/lib/api";
import { listAssessments, requireAssessmentAccess } from "@/lib/queries/assessments";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

export async function GET(request: NextRequest) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { rows, total, overview } = await listAssessments(
      readSearch(request.nextUrl.searchParams.get("search")),
    );
    return { data: rows, meta: { total }, overview };
  });
}

/**
 * Creates an empty assessment.
 *
 * Deliberately empty: an assessment with no questions is a valid draft, and
 * requiring the first question up front would mean composing the whole paper in
 * one dialog before anything could be saved.
 */
export async function POST(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireAssessmentAccess();

    const body = (await request.json().catch(() => null)) as {
      title?: unknown;
      description?: unknown;
    } | null;

    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title) throw badRequest("A title is required.");

    const created = await strapiFetch<StrapiResponse<{ documentId: string }>>("/assessments", {
      method: "POST",
      body: {
        data: {
          title,
          description:
            typeof body?.description === "string" ? body.description.trim() || null : null,
          createdByUserId: viewer.id,
        },
      },
    });

    return { data: created.data };
  });
}
