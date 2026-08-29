import "server-only";

import { badRequest } from "@/lib/api";
import { BLOG_STATUSES, normalizeTags, type BlogStatus } from "@/lib/blog-status";

/** The editor's payload, before anything has been trusted. */
export interface BlogPostBody {
  title?: unknown;
  slug?: unknown;
  excerpt?: unknown;
  body?: unknown;
  tags?: unknown;
  categoryId?: unknown;
  status?: unknown;
  liveAt?: unknown;
  seoTitle?: unknown;
  seoDescription?: unknown;
  coverId?: unknown;
  archivedAt?: unknown;
}

/**
 * An ISO instant, `null` to clear, or `undefined` for "not sent".
 *
 * The three-way return is what lets a PATCH tell "clear this date" apart from
 * "leave it alone" — collapsing them would make every partial save wipe every
 * date the form did not include.
 */
export function readDate(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  if (!value.trim()) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

export function readStatus(value: unknown): BlogStatus | undefined {
  return typeof value === "string" && (BLOG_STATUSES as readonly string[]).includes(value)
    ? (value as BlogStatus)
    : undefined;
}

/**
 * The fields shared by create and update, normalised.
 *
 * `partial` is what separates the two: on create every absent field takes its
 * default, on update an absent field must not be written at all — otherwise
 * saving the SEO tab would blank the body.
 */
export function readPostFields(
  body: BlogPostBody,
  { partial }: { partial: boolean },
): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  const setIf = (key: string, value: unknown, present: boolean) => {
    if (present || !partial) data[key] = value;
  };

  setIf(
    "excerpt",
    typeof body.excerpt === "string" ? body.excerpt.trim() || null : null,
    typeof body.excerpt === "string" || body.excerpt === null,
  );
  setIf(
    "body",
    typeof body.body === "string" ? body.body : null,
    typeof body.body === "string" || body.body === null,
  );
  setIf("tags", normalizeTags(body.tags), Array.isArray(body.tags));
  setIf(
    "seoTitle",
    typeof body.seoTitle === "string" ? body.seoTitle.trim() || null : null,
    typeof body.seoTitle === "string" || body.seoTitle === null,
  );
  setIf(
    "seoDescription",
    typeof body.seoDescription === "string" ? body.seoDescription.trim() || null : null,
    typeof body.seoDescription === "string" || body.seoDescription === null,
  );

  // `null` detaches the category; absent leaves it. A post with no category is
  // legitimate — the shelf is optional, the tags are not the shelf.
  if (body.categoryId === null) data.category = null;
  else if (typeof body.categoryId === "string" && body.categoryId) {
    data.category = body.categoryId;
  }

  if (body.coverId === null) data.cover = null;
  else if (typeof body.coverId === "number") data.cover = body.coverId;

  return data;
}

/**
 * Refuses a scheduled post with no date.
 *
 * ⚠️ Checked here rather than left to the CMS's normaliser, which fills in
 * `liveAt` only for `published`. A `scheduled` row with no date is
 * invisible for ever — it is never past a moment it does not have — and it
 * would look saved.
 */
export function assertScheduleIsUsable(
  status: BlogStatus | undefined,
  liveAt: string | null | undefined,
  existing: string | null,
): void {
  if (status !== "scheduled") return;
  const resolved = liveAt === undefined ? existing : liveAt;
  if (!resolved) throw badRequest("A scheduled post needs the date it should go live.");
}
