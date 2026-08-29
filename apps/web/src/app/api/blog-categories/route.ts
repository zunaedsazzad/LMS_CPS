import type { NextRequest } from "next/server";

import { ApiError, badRequest, forbidden, requireViewer, respond } from "@/lib/api";
import { canManageBlog } from "@/lib/permissions";
import { listBlogCategories } from "@/lib/queries/blog";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";
import { slugify } from "@/lib/utils";

/**
 * The category list.
 *
 * Open to any signed-in caller, because the editor's picker needs it and a
 * shelf label is published the moment it exists — the public archive renders
 * the same list server-side without a session at all.
 */
export async function GET() {
  return respond(async () => {
    await requireViewer();
    return { data: await listBlogCategories() };
  });
}

/** Creates a category. Admin or Content Manager, same as posts. */
export async function POST(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageBlog(viewer.role)) throw forbidden("You cannot manage the blog.");

    const body = ((await request.json().catch(() => null)) ?? {}) as {
      name?: unknown;
      description?: unknown;
    };

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2) throw badRequest("A category name needs at least 2 characters.");

    const slug = slugify(name);
    if (!slug) throw badRequest("That name produces an empty URL.");

    // Categories are picked from a list rather than typed, so two with the same
    // name would be indistinguishable in the picker — refused rather than
    // silently created alongside its twin.
    const clash = await strapiFetch<StrapiResponse<{ documentId: string }[]>>(
      "/blog-categories",
      {
        query: { "filters[slug][$eq]": slug, "fields[0]": "documentId", "pagination[pageSize]": 1 },
      },
    );
    if (clash.data.length > 0) throw new ApiError(409, "That category already exists.");

    const created = await strapiFetch<StrapiResponse<{ documentId: string }>>("/blog-categories", {
      method: "POST",
      body: {
        data: {
          name,
          slug,
          description:
            typeof body.description === "string" ? body.description.trim() || null : null,
        },
      },
    });

    return { data: created.data };
  });
}
