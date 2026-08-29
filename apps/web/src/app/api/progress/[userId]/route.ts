import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { getProgressSummary, requireProgressAccess } from "@/lib/queries/progress";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  return respond(async () => {
    const { userId } = await params;
    await requireProgressAccess(userId);
    const { courses, summary } = await getProgressSummary(userId);
    return { data: courses, meta: summary };
  });
}
