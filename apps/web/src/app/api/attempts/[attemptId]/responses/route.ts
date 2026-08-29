import type { NextRequest } from "next/server";

import { badRequest, requireViewer, respond } from "@/lib/api";
import { strapiFetch } from "@/lib/strapi";

/** Saves one answer. Called on every change, so it must stay cheap and idempotent. */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { attemptId } = await params;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (typeof body?.questionId !== "string") throw badRequest("A question is required.");

    const response = await strapiFetch<{
      data: { answeredQuestions: number; totalQuestions: number };
    }>(`/assessment-attempts/${attemptId}/responses`, {
      method: "PUT",
      body: { data: body },
    });

    return response.data;
  });
}
