import type { NextRequest } from "next/server";

import { badRequest, respond } from "@/lib/api";
import { requireAssessmentAccess } from "@/lib/queries/assessments";
import { strapiFetch } from "@/lib/strapi";

/** Reorders within the assessment. A fractional index, so one move writes one row. */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ questionId: string }> },
) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { questionId } = await params;

    const body = (await request.json().catch(() => null)) as { toIndex?: unknown } | null;
    const toIndex = Number(body?.toIndex);
    if (!Number.isInteger(toIndex) || toIndex < 0) throw badRequest("A target position is required.");

    await strapiFetch(`/assessment-questions/${questionId}/move`, {
      method: "PUT",
      body: { data: { toIndex } },
    });

    return { moved: true };
  });
}
