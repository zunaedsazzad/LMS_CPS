import type { NextRequest } from "next/server";

import { ApiError, badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import {
  assertScheduleIsUsable,
  readDate,
  readPostFields,
  readStatus,
  type BlogPostBody,
} from "@/lib/blog-input";
import { canManageBlog } from "@/lib/permissions";
import { getBlogPost, isBlogSlugAvailable } from "@/lib/queries/blog";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";
import { slugify } from "@/lib/utils";

/** The post as the editor needs it — body, SEO and all. Manager-only. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ postId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageBlog(viewer.role)) throw forbidden("You cannot manage the blog.");

    const { postId } = await params;
    const post = await getBlogPost(postId);
    if (!post) throw notFound("Post not found.");

    return { data: post };
  });
}

/**
 * Edits a post.
 *
 * Partial by design: the editor saves whichever tab you were on, so an absent
 * field must be left alone rather than written as empty. `readPostFields`
 * carries that distinction — see the `partial` flag there.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ postId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageBlog(viewer.role)) throw forbidden("You cannot edit posts.");

    const { postId } = await params;
    const existing = await getBlogPost(postId);
    if (!existing) throw notFound("Post not found.");

    const body = ((await request.json().catch(() => null)) ?? {}) as BlogPostBody;
    const data = readPostFields(body, { partial: true });

    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (title.length < 3) throw badRequest("A title needs at least 3 characters.");
      data.title = title;
    }

    if (typeof body.slug === "string") {
      const slug = slugify(body.slug);
      if (!slug) throw badRequest("That URL is empty.");
      if (!(await isBlogSlugAvailable(slug, postId))) {
        throw new ApiError(409, "That URL is already taken.");
      }
      data.slug = slug;
    }

    const status = readStatus(body.status);
    const liveAt = readDate(body.liveAt);
    assertScheduleIsUsable(status ?? existing.status, liveAt, existing.liveAt);

    if (status) data.status = status;
    if (liveAt !== undefined) data.liveAt = liveAt;

    const archivedAt = readDate(body.archivedAt);
    if (archivedAt !== undefined) data.archivedAt = archivedAt;

    if (Object.keys(data).length === 0) throw badRequest("Nothing to update.");

    const updated = await strapiFetch<StrapiResponse<{ documentId: string; slug: string }>>(
      `/blog-posts/${postId}`,
      { method: "PUT", body: { data } },
    );

    return { data: updated.data };
  });
}

/**
 * Deletes a post outright.
 *
 * Nothing references a post, so there is no cascade to warn about — which is
 * exactly why archiving exists beside this and is what the list offers first: a
 * post taken out of circulation usually wants to stay readable at its own URL
 * for whoever already has the link, and deleting is the one that cannot be
 * undone.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ postId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageBlog(viewer.role)) throw forbidden("You cannot delete posts.");

    const { postId } = await params;
    await strapiFetch(`/blog-posts/${postId}`, { method: "DELETE" });

    return { data: { documentId: postId } };
  });
}
