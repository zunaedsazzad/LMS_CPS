/**
 * When a post is visible, and to whom.
 *
 * ⚠️ **Visibility is `status` AND `liveAt`, never `status` alone.** A
 * `scheduled` post is one whose author has finished it and named a moment; it
 * becomes public at that moment with nobody present to press anything. Reading
 * the status on its own would either publish it early or leave it dark forever,
 * depending on which way the mistake fell.
 *
 * ⚠️ **The column is `liveAt`, and it must never be called `publishedAt`.**
 * `publishedAt` is reserved by Strapi's own draft-and-publish machinery, and it
 * is reserved even on a content type with `draftAndPublish: false` — Strapi
 * stamps the row's creation time over whatever you write there. It fails
 * silently and it fails in the worst possible direction: every scheduled post
 * comes back with a date in the past, so the archive publishes everything the
 * moment it is saved. Found by seeding one post for tomorrow and watching an
 * anonymous request serve it.
 *
 * The mirror of this lives at `apps/web/src/lib/blog-status.ts`, which decides
 * what an editor is *shown*. This copy decides what is *served*.
 */

export const BLOG_STATUSES = ['draft', 'scheduled', 'published'] as const;
export type BlogStatus = (typeof BLOG_STATUSES)[number];

export function isBlogStatus(value: unknown): value is BlogStatus {
  return typeof value === 'string' && (BLOG_STATUSES as readonly string[]).includes(value);
}

/**
 * The filter that narrows a listing to what the public may read.
 *
 * `published` needs a `liveAt` in the past too — a row marked published
 * with no date is a half-saved edit, and serving it would put an undated post
 * at an unpredictable place in every list that sorts by date.
 */
export function publicPostFilter(now: Date = new Date()): Record<string, unknown> {
  const instant = now.toISOString();
  return {
    archivedAt: { $null: true },
    $or: [
      { status: 'published', liveAt: { $lte: instant } },
      { status: 'scheduled', liveAt: { $lte: instant } },
    ],
  };
}

/** Whether one loaded row may be served to someone who cannot manage the blog. */
export function isPubliclyVisible(
  post: { status?: unknown; liveAt?: unknown; archivedAt?: unknown },
  now: number = Date.now()
): boolean {
  if (post.archivedAt) return false;
  if (post.status !== 'published' && post.status !== 'scheduled') return false;
  if (typeof post.liveAt !== 'string' && !(post.liveAt instanceof Date)) return false;

  const at =
    post.liveAt instanceof Date
      ? post.liveAt.getTime()
      : new Date(post.liveAt).getTime();

  return Number.isFinite(at) && at <= now;
}

/**
 * Reading time in whole minutes, floored at one.
 *
 * 200 words a minute, and deliberately crude: the figure is a courtesy, and a
 * more elaborate model would still be wrong about anyone in particular. Zero
 * minutes is the one answer it must never give — a post that exists takes some
 * time to read.
 */
export function readingMinutesFor(body: string | null | undefined): number {
  if (!body) return 1;
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** Trimmed, de-duplicated, capped. Tags arrive from a free-text field. */
export function sanitizeTags(value: unknown, max = 20): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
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
