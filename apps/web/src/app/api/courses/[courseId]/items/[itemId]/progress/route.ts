import type { NextRequest } from "next/server";

import { requireViewer, respond } from "@/lib/api";
import { strapiFetch } from "@/lib/strapi";

/**
 * Marks this item as reached by the caller.
 *
 * The owner is never sent — the CMS takes it from the session. Passing a user id
 * from here would reintroduce exactly the hole this endpoint replaced.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { itemId } = await params;
    const response = await strapiFetch<{ data: unknown; meta: { created?: boolean } }>(
      `/lesson-items/${itemId}/progress`,
      { method: "POST" },
    );
    return { data: response.data, meta: response.meta };
  });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { itemId } = await params;
    const response = await strapiFetch<{ data: { removed: number } }>(
      `/lesson-items/${itemId}/progress`,
      { method: "DELETE" },
    );
    return response.data;
  });
}
