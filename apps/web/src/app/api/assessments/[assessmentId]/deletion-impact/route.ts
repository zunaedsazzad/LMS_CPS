import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { getDeletionImpact, requireAssessmentAccess } from "@/lib/queries/assessments";

/** Counted live: it is the number a confirmation states, and a cascade cannot be undone. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ assessmentId: string }> },
) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { assessmentId } = await params;
    return { data: await getDeletionImpact(assessmentId) };
  });
}
