/**
 * Blog vocabulary shared by the client editor, the client filter bar and the
 * server queries that serve them.
 *
 * Deliberately its OWN module rather than living in `queries/blog.ts`: that
 * file is `server-only`, and importing a constant from it into a client
 * component drags `strapi.ts`, `auth.ts` and `env.ts` into the browser bundle.
 * The build refuses it — which is exactly what `server-only` is for — and the
 * fix is to put shared vocabulary somewhere both sides may read. Same reason
 * `catalogue-sort.ts` exists beside this.
 *
 * ⚠️ Nothing here decides what is *served*. `apps/cms/src/lib/blog.ts` holds
 * the authoritative visibility rule; this copy decides what an editor is shown.
 */

export const BLOG_STATUSES = ["draft", "scheduled", "published"] as const;
export type BlogStatus = (typeof BLOG_STATUSES)[number];

export function isBlogStatus(value: unknown): value is BlogStatus {
  return typeof value === "string" && (BLOG_STATUSES as readonly string[]).includes(value);
}

export const BLOG_STATUS_LABEL: Record<BlogStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  published: "Published",
};

export const BLOG_STATUS_HINT: Record<BlogStatus, string> = {
  draft: "Only visible to you and other people who manage the blog.",
  scheduled: "Goes live on its own at the date below. Nobody has to press anything.",
  published: "Live now. Leave the date blank and it is stamped as you save.",
};

export const BLOG_SORTS = ["newest", "oldest", "title", "updated"] as const;
export type BlogSort = (typeof BLOG_SORTS)[number];

export const BLOG_SORT_LABEL: Record<BlogSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  title: "Title (A–Z)",
  updated: "Recently edited",
};

export function isBlogSort(value: unknown): value is BlogSort {
  return typeof value === "string" && (BLOG_SORTS as readonly string[]).includes(value);
}

/**
 * Whether a row is live for a reader, right now.
 *
 * A mirror of the CMS's `isPubliclyVisible`, used only to LABEL a row in the
 * editor — a post marked `scheduled` whose moment has passed is live, and
 * showing it as "Scheduled" would have an author chasing a publish that already
 * happened.
 */
export function isLive(
  post: { status: BlogStatus; liveAt: string | null; archivedAt?: string | null },
  now: number = Date.now(),
): boolean {
  if (post.archivedAt) return false;
  if (post.status === "draft" || !post.liveAt) return false;
  const at = new Date(post.liveAt).getTime();
  return Number.isFinite(at) && at <= now;
}

/**
 * Trimmed, de-duplicated, capped — the mirror of the CMS's `sanitizeTags`.
 *
 * Shared rather than duplicated because the editor needs the same answer as the
 * route: a tag the form accepted and the server then dropped is a tag the
 * author will keep re-adding.
 */
export function normalizeTags(value: unknown, max = 20): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const tag = entry.trim();
    // Compared case-insensitively but stored as typed: "React" and "react" are
    // one tag, and the author's capitalisation is the one readers see.
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
    if (tags.length >= max) break;
  }
  return tags;
}

/** 200 words a minute, floored at one. The mirror of the CMS's own helper. */
export function readingMinutesFor(body: string | null | undefined): number {
  if (!body) return 1;
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
