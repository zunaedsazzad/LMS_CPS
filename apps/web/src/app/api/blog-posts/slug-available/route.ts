import type { NextRequest } from "next/server";

import { requireViewer, respond } from "@/lib/api";
import { canManageBlog } from "@/lib/permissions";
import { isBlogSlugAvailable } from "@/lib/queries/blog";
import { slugify } from "@/lib/utils";

/**
 * Live slug availability for the post editor.
 *
 * `excludeId` is what makes this usable while editing: without it a post always
 * collides with itself and the form reports its own URL as taken.
 *
 * The answer is advisory. The write handlers re-check and can still return 409 —
 * two authors typing the same slug at once both see "available" here, and only
 * the write can decide between them.
 */
export async function GET(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageBlog(viewer.role)) return { available: false, slug: "" };

    const params = request.nextUrl.searchParams;
    const slug = slugify(params.get("slug") ?? "");
    if (!slug) return { available: false, slug: "", reason: "empty" as const };

    return {
      slug,
      available: await isBlogSlugAvailable(slug, params.get("excludeId") ?? undefined),
    };
  });
}
