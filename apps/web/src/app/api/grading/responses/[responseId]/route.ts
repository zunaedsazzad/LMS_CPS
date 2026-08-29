import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { requireGradingAccess } from "@/lib/queries/grading";
import { strapiFetch } from "@/lib/strapi";

/**
 * Marks one answer.
 *
 * Returns the attempt's recomputed totals rather than just the response, so the
 * marking screen shows the running score without a second fetch — and shows the
 * server's arithmetic rather than its own guess at it.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ responseId: string }> },
) {
  return respond(async () => {
    await requireGradingAccess();
    const { responseId } = await params;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

    const response = await strapiFetch<{
      data: { pointsEarned: number; maxPoints: number; gradeState: string };
    }>(`/grading/responses/${responseId}`, { method: "PUT", body: { data: body ?? {} } });

    return response.data;
  });
}
