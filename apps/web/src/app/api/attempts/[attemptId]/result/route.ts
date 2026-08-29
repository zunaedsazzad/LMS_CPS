import type { NextRequest } from "next/server";

import { requireViewer, respond } from "@/lib/api";
import { strapiFetch } from "@/lib/strapi";

/**
 * The student's own result, already gated field by field by the CMS.
 *
 * Nothing is filtered here. The visibility matrix lives with the placement and
 * is applied where the answer key is — a second filter on this side could only
 * be weaker, and a weaker filter that runs later is how a key leaks.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { attemptId } = await params;
    const response = await strapiFetch<{ data: unknown }>(
      `/assessment-attempts/${attemptId}/result`,
    );
    return { data: response.data };
  });
}
