import type { NextRequest } from "next/server";

import { requireViewer, respond } from "@/lib/api";
import type { TakerAttempt } from "@/lib/assessments";
import { strapiFetch } from "@/lib/strapi";

/**
 * The caller's own attempt at this placement, or null.
 *
 * Authorisation is the CMS's job here, not this route's. The attempt endpoints
 * run the curriculum ladder — the same one that decided whether the item could
 * be opened at all — and duplicating a weaker version of it here would only
 * create somewhere for the two to disagree.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { itemId } = await params;
    const response = await strapiFetch<{ data: TakerAttempt | null }>(
      `/lesson-items/${itemId}/attempt`,
    );
    return { data: response.data };
  });
}

/** Starts the attempt, or hands back the one already running. */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { itemId } = await params;
    const response = await strapiFetch<{ data: TakerAttempt; meta: { resumed: boolean } }>(
      `/lesson-items/${itemId}/attempt`,
      { method: "POST" },
    );
    return { data: response.data, meta: response.meta };
  });
}
