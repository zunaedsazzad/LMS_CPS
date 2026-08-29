import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { requireGradingAccess } from "@/lib/queries/grading";
import { strapiFetch } from "@/lib/strapi";

/** Releases (or withdraws) every settled result on this placement at once. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  return respond(async () => {
    await requireGradingAccess();
    const { itemId } = await params;

    const body = (await request.json().catch(() => null)) as { published?: unknown } | null;
    const published = body?.published !== false;

    const response = await strapiFetch<{ data: { updated: number; resultPublished: boolean } }>(
      `/lesson-items/${itemId}/publish-results`,
      { method: "POST", body: { data: { published } } },
    );

    return response.data;
  });
}
