import type { NextRequest } from "next/server";

import {
  ApiError,
  badRequest,
  forbidden,
  readEnum,
  readPaging,
  readSearch,
  requireViewer,
  respond,
} from "@/lib/api";
import {
  assertScheduleIsUsable,
  readDate,
  readPostFields,
  readStatus,
  type BlogPostBody,
} from "@/lib/blog-input";
import { BLOG_SORTS, BLOG_STATUSES } from "@/lib/blog-status";
import { canManageBlog } from "@/lib/permissions";
import { isBlogSlugAvailable, listBlogPosts } from "@/lib/queries/blog";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";
import { slugify } from "@/lib/utils";

const STATUS_FILTERS = [...BLOG_STATUSES, "all"] as const;

/**
 * The dashboard's post list.
 *
 * Manager-only, unlike the public archive at `/blog` which is rendered server
 * side from the same query: this route is the one that can ask for drafts and
 * archived rows, and Strapi would refuse those to anyone else anyway — but a
 * hand-typed request should be refused here rather than reaching the CMS to
 * find out.
 */
export async function GET(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageBlog(viewer.role)) throw forbidden("You cannot manage the blog.");

    const params = request.nextUrl.searchParams;
    const { page, pageSize } = readPaging(params);

    const result = await listBlogPosts({
      search: readSearch(params.get("search")),
      category: readSearch(params.get("category")),
      tag: readSearch(params.get("tag")),
      status: readEnum(params.get("status"), STATUS_FILTERS, "all"),
      sort: readEnum(params.get("sort"), BLOG_SORTS, "updated"),
      page,
      pageSize,
      includeArchived: params.get("includeArchived") === "true",
    });

    return {
      data: result.posts,
      meta: { page, pageSize, total: result.total, pageCount: result.pageCount, tags: result.tags },
    };
  });
}

/**
 * Publishes a new post.
 *
 * The slug is required at create and unique, for the same reason a course's is:
 * a row that can exist without one is reachable only at its id, and adding a
 * slug later leaves *both* URLs returning 200 and self-canonicalising — two
 * indexable URLs for one page.
 */
export async function POST(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageBlog(viewer.role)) throw forbidden("You cannot write posts.");

    const body = ((await request.json().catch(() => null)) ?? {}) as BlogPostBody;

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (title.length < 3) throw badRequest("A title needs at least 3 characters.");

    const slug = slugify(typeof body.slug === "string" && body.slug.trim() ? body.slug : title);
    if (!slug) throw badRequest("That URL is empty.");
    if (!(await isBlogSlugAvailable(slug))) {
      throw new ApiError(409, "That URL is already taken.");
    }

    const status = readStatus(body.status) ?? "draft";
    const liveAt = readDate(body.liveAt);
    assertScheduleIsUsable(status, liveAt, null);

    const data: Record<string, unknown> = {
      ...readPostFields(body, { partial: false }),
      title,
      slug,
      status,
    };
    if (liveAt !== undefined) data.liveAt = liveAt;

    const created = await strapiFetch<StrapiResponse<{ documentId: string; slug: string }>>(
      "/blog-posts",
      { method: "POST", body: { data } },
    );

    return { data: created.data };
  });
}
