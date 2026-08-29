import type { NextRequest } from "next/server";

import { badRequest, notFound, respond } from "@/lib/api";
import { getBuilderView, requireAssessmentAccess } from "@/lib/queries/assessments";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

/** The builder view — questions, answer keys and per-question issues. Authors only. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ assessmentId: string }> },
) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { assessmentId } = await params;
    return { data: await getBuilderView(assessmentId) };
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ assessmentId: string }> },
) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { assessmentId } = await params;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const data: Record<string, unknown> = {};

    if (typeof body?.title === "string") {
      const title = body.title.trim();
      if (!title) throw badRequest("A title is required.");
      data.title = title;
    }
    if (body?.description !== undefined) {
      data.description =
        typeof body.description === "string" ? body.description.trim() || null : null;
    }
    if (Object.keys(data).length === 0) throw badRequest("Nothing to update.");

    const updated = await strapiFetch<StrapiResponse<{ documentId: string }>>(
      `/assessments/${assessmentId}`,
      { method: "PUT", body: { data } },
    );
    if (!updated?.data) throw notFound("No such assessment.");
    return { data: updated.data };
  });
}

/** Deletes the assessment, its questions, its placements and every attempt at it. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ assessmentId: string }> },
) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { assessmentId } = await params;

    const result = await strapiFetch<{
      data: { deleted: boolean; placementsRemoved: number; attemptsRemoved: number };
    }>(`/assessments/${assessmentId}`, { method: "DELETE" });

    return result.data;
  });
}
