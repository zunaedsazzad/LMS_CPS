import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { getGraderAttempt, requireGradingAccess } from "@/lib/queries/grading";

/** One attempt as its marker sees it — every answer, and every answer key. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  return respond(async () => {
    await requireGradingAccess();
    const { attemptId } = await params;
    return { data: await getGraderAttempt(attemptId) };
  });
}
