import type { NextRequest } from "next/server";

import { requireViewer, respond } from "@/lib/api";
import type { AssessmentPreview } from "@/lib/assessments";
import { strapiFetch } from "@/lib/strapi";

/**
 * The paper, for staff who wrote it or have to mark it.
 *
 * Authorisation is the CMS's, as with the attempt endpoints beside this one:
 * it resolves `curriculum.manage` or `grading.manage` against the course the
 * placement actually belongs to, which is not something this route can see
 * without re-deriving it — and a weaker second copy would only give the two
 * somewhere to disagree.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { itemId } = await params;
    const response = await strapiFetch<{ data: AssessmentPreview }>(
      `/lesson-items/${itemId}/preview`,
    );
    return { data: response.data };
  });
}
