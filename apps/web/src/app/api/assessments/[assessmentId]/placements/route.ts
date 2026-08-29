import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { listAssessmentPlacements, requireAssessmentAccess } from "@/lib/queries/assessments";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ assessmentId: string }> },
) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { assessmentId } = await params;
    return listAssessmentPlacements(assessmentId);
  });
}
