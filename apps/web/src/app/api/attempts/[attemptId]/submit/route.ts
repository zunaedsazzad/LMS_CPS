import type { NextRequest } from "next/server";

import { requireViewer, respond } from "@/lib/api";
import { strapiFetch } from "@/lib/strapi";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { attemptId } = await params;

    const response = await strapiFetch<{
      data: { attemptId: string; status: string; gradeState: string; isLate: boolean };
    }>(`/assessment-attempts/${attemptId}/submit`, { method: "POST" });

    return response.data;
  });
}
