import "server-only";

import type { BlogSort, BlogStatus } from "@/lib/blog-status";
import { mediaUrl, strapiFetch, strapiFetchOr, type StrapiResponse } from "@/lib/strapi";

export interface BlogCategory {
  documentId: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface BlogPostCard {
  documentId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  coverUrl: string | null;
  tags: string[];
  status: BlogStatus;
  liveAt: string | null;
  updatedAt: string;
  readingMinutes: number;
  archivedAt: string | null;
  category: BlogCategory | null;
}

export interface BlogPost extends BlogPostCard {
  body: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  authorUserId: string | null;
  /*
   * The media id, for the editor only — a public card needs the URL and nothing
   * else, so this is not on `BlogPostCard`. Sending it back is how a save keeps
   * an unchanged cover attached.
   */
  coverId: number | null;
}

interface RawCategory {
  documentId: string;
  name: string;
  slug: string;
  description: string | null;
}

interface RawPost {
  documentId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body?: string | null;
  tags: unknown;
  status: BlogStatus;
  liveAt: string | null;
  updatedAt: string;
  readingMinutes: number | null;
  archivedAt: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  authorUserId?: string | null;
  cover: { id: number; url: string } | null;
  category: RawCategory | null;
}

function toCategory(row: RawCategory | null): BlogCategory | null {
  return row
    ? {
        documentId: row.documentId,
        name: row.name,
        slug: row.slug,
        description: row.description,
      }
    : null;
}

function toCard(post: RawPost): BlogPostCard {
  return {
    documentId: post.documentId,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    coverUrl: mediaUrl(post.cover?.url),
    tags: Array.isArray(post.tags) ? (post.tags as string[]) : [],
    status: post.status,
    liveAt: post.liveAt,
    updatedAt: post.updatedAt,
    readingMinutes: post.readingMinutes ?? 1,
    archivedAt: post.archivedAt,
    category: toCategory(post.category),
  };
}

function toPost(post: RawPost): BlogPost {
  return {
    ...toCard(post),
    body: post.body ?? null,
    seoTitle: post.seoTitle ?? null,
    seoDescription: post.seoDescription ?? null,
    authorUserId: post.authorUserId ?? null,
    coverId: post.cover?.id ?? null,
  };
}

/**
 * ⚠️ `sort` is whitelisted through this map, never cast.
 *
 * The value arrives in a query string and reaches Strapi's sort parser; an
 * unrecognised one has to resolve to the default rather than being trusted
 * through. Same rule the catalogue follows.
 *
 * `oldest` and `newest` sort on `liveAt`, which is null for a draft —
 * Postgres puts nulls last on ASC and first on DESC, so a draft-heavy archive
 * would open on a wall of undated rows. The dashboard therefore defaults to
 * `updated`, and the public archive only ever sees published rows.
 */
const SORT_FIELD: Record<BlogSort, string> = {
  newest: "liveAt:desc",
  oldest: "liveAt:asc",
  title: "title:asc",
  updated: "updatedAt:desc",
};

const CARD_FIELDS = {
  "populate[cover][fields][0]": "url",
  "populate[category][fields][0]": "name",
  "populate[category][fields][1]": "slug",
  "populate[category][fields][2]": "description",
  "fields[0]": "title",
  "fields[1]": "slug",
  "fields[2]": "excerpt",
  "fields[3]": "tags",
  "fields[4]": "status",
  "fields[5]": "liveAt",
  "fields[6]": "updatedAt",
  "fields[7]": "readingMinutes",
  "fields[8]": "archivedAt",
} as const;

export interface BlogListFilters {
  search: string | null;
  category: string | null;
  tag: string | null;
  status: BlogStatus | "all";
  sort: BlogSort;
  page: number;
  pageSize: number;
  /** Include archived rows. Only the dashboard ever asks for them. */
  includeArchived?: boolean;
}

export interface BlogListResult {
  posts: BlogPostCard[];
  total: number;
  pageCount: number;
  /** Every tag in the archive, not just on this page — see `listCatalogue`. */
  tags: string[];
}

/**
 * Lists posts.
 *
 * **What comes back depends on who is asking**, and that decision is Strapi's,
 * not this function's: the controller AND-s a public scope onto the query for
 * anyone who cannot manage the blog. So the same call serves the dashboard and
 * the public archive, and a `status` filter that a reader sends can only ever
 * narrow what they were already allowed to see.
 *
 * Never throws for a reader — a CMS that is down should cost a visitor the
 * list, not the page. The dashboard passes `includeArchived` and reads errors
 * through its own route, which does surface them.
 */
export async function listBlogPosts(filters: BlogListFilters): Promise<BlogListResult> {
  const empty: BlogListResult = { posts: [], total: 0, pageCount: 1, tags: [] };

  return strapiFetchOr(empty, async () => {
    const query: Record<string, string | number> = {
      ...CARD_FIELDS,
      sort: SORT_FIELD[filters.sort],
      "pagination[page]": filters.page,
      "pagination[pageSize]": filters.pageSize,
    };

    if (!filters.includeArchived) query["filters[archivedAt][$null]"] = "true";
    if (filters.search) query["filters[title][$containsi]"] = filters.search;
    if (filters.status !== "all") query["filters[status][$eq]"] = filters.status;
    if (filters.category) query["filters[category][slug][$eq]"] = filters.category;

    /*
     * Tags live in a JSON array column, which Strapi cannot filter inside — the
     * same problem `subject` has on the catalogue, solved the same way: match in
     * the facet pass, then hand the ids back as an `$in`. Trimming a page after
     * the fact would make the pager lie about how many results there are.
     */
    const facets = await strapiFetch<
      StrapiResponse<{ documentId: string; tags: unknown }[]>
    >("/blog-posts", {
      query: {
        ...(filters.includeArchived ? {} : { "filters[archivedAt][$null]": "true" }),
        "fields[0]": "tags",
        "pagination[pageSize]": 500,
      },
    });

    const tagSet = new Set<string>();
    for (const row of facets.data) {
      if (!Array.isArray(row.tags)) continue;
      for (const tag of row.tags as string[]) if (tag?.trim()) tagSet.add(tag.trim());
    }
    const tags = [...tagSet].sort((a, b) => a.localeCompare(b));

    if (filters.tag) {
      const needle = filters.tag.toLowerCase();
      const matching = facets.data
        .filter(
          (row) =>
            Array.isArray(row.tags) &&
            (row.tags as string[]).some((tag) => tag?.toLowerCase() === needle),
        )
        .map((row) => row.documentId);

      // Returning early matters: Strapi silently DROPS an empty `$in` and would
      // then list every post as if no tag had been asked for.
      if (matching.length === 0) return { ...empty, tags };
      matching.forEach((id, index) => {
        query[`filters[documentId][$in][${index}]`] = id;
      });
    }

    const response = await strapiFetch<StrapiResponse<RawPost[]>>("/blog-posts", { query });
    const total = response.meta.pagination?.total ?? response.data.length;

    return {
      posts: response.data.map(toCard),
      total,
      pageCount: Math.max(1, Math.ceil(total / filters.pageSize)),
      tags,
    };
  });
}

/**
 * One post by slug, with its body.
 *
 * By slug rather than by id because that is what the URL carries, and Strapi
 * 404s an unpublished row for a reader on its own — so an empty result here is
 * indistinguishable from "no such post", which is the point.
 */
export async function getBlogPostBySlug(slug: string): Promise<BlogPost | null> {
  return strapiFetchOr(null, async () => {
    const response = await strapiFetch<StrapiResponse<RawPost[]>>("/blog-posts", {
      query: {
        "filters[slug][$eq]": slug,
        ...CARD_FIELDS,
        "fields[9]": "body",
        "fields[10]": "seoTitle",
        "fields[11]": "seoDescription",
        "fields[12]": "authorUserId",
        "pagination[pageSize]": 1,
      },
    });
    const row = response.data[0];
    return row ? toPost(row) : null;
  });
}

/** One post by id, for the editor. Errors surface — a failed load is not empty. */
export async function getBlogPost(documentId: string): Promise<BlogPost | null> {
  const response = await strapiFetch<StrapiResponse<RawPost | null>>(
    `/blog-posts/${documentId}`,
    {
      query: {
        ...CARD_FIELDS,
        "fields[9]": "body",
        "fields[10]": "seoTitle",
        "fields[11]": "seoDescription",
        "fields[12]": "authorUserId",
      },
    },
  );
  return response.data ? toPost(response.data) : null;
}

export async function listBlogCategories(): Promise<BlogCategory[]> {
  return strapiFetchOr([], async () => {
    const response = await strapiFetch<StrapiResponse<RawCategory[]>>("/blog-categories", {
      query: {
        "fields[0]": "name",
        "fields[1]": "slug",
        "fields[2]": "description",
        sort: "name:asc",
        "pagination[pageSize]": 100,
      },
    });
    return response.data.map((row) => toCategory(row)!).filter(Boolean);
  });
}

/** Whether a slug is free, excluding the post being edited. */
export async function isBlogSlugAvailable(slug: string, exceptId?: string): Promise<boolean> {
  const response = await strapiFetch<StrapiResponse<{ documentId: string }[]>>("/blog-posts", {
    query: {
      "filters[slug][$eq]": slug,
      "fields[0]": "documentId",
      "pagination[pageSize]": 2,
    },
  });
  // A post always matches its own slug, so excluding itself is what makes
  // "save without changing the URL" work at all.
  return response.data.every((row) => row.documentId === exceptId);
}
