import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { requireGradingAccess } from "@/lib/queries/grading";
import { strapiFetch } from "@/lib/strapi";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  return respond(async () => {
    await requireGradingAccess();
    const { attemptId } = await params;

    const body = (await request.json().catch(() => null)) as { published?: unknown } | null;
    const published = body?.published !== false;

    const response = await strapiFetch<{ data: { attemptId: string; resultPublished: boolean } }>(
      `/grading/attempts/${attemptId}/publish`,
      { method: "POST", body: { data: { published } } },
    );

    return response.data;
  });
}
