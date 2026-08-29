import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { requireAssessmentAccess } from "@/lib/queries/assessments";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

/** Edits a question in place. The CMS re-normalises the whole content bag. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ questionId: string }> },
) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { questionId } = await params;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

    const updated = await strapiFetch<StrapiResponse<{ documentId: string }>>(
      `/assessment-questions/${questionId}`,
      { method: "PUT", body: { data: body ?? {} } },
    );

    return { data: updated.data };
  });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ questionId: string }> },
) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { questionId } = await params;
    await strapiFetch(`/assessment-questions/${questionId}`, { method: "DELETE" });
    return { deleted: true };
  });
}
