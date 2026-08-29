/**
 * Blog post controller.
 *
 * The generated CRUD is kept, with three things layered on:
 *
 *  - `find` / `findOne` **narrow what an outsider sees**. Drafts and posts
 *    scheduled for the future are invisible, and a direct hit on one 404s
 *    rather than 403ing — an unpublished post must not confirm its own
 *    existence, and least of all its slug, which is usually its headline.
 *  - `create` / `update` **derive what must not be typed**: the author, the
 *    reading time, and `liveAt` when a post is published without one.
 *  - `tags` are sanitised on the way in, like every other free-text array.
 */
import { factories } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import {
  isPubliclyVisible,
  publicPostFilter,
  readingMinutesFor,
  sanitizeTags,
} from '../../../lib/blog';
import { getViewer } from '../../../lib/guards';

const { NotFoundError } = errors;

/** Admin or Content Manager — the same set the write policy admits. */
function canManage(ctx: Context): boolean {
  const role = getViewer(ctx)?.role;
  return role === 'admin' || role === 'content_manager';
}

/**
 * Normalises whatever the editor sent into what the row should hold.
 *
 * ⚠️ `liveAt` is filled in HERE when a post goes public without one,
 * rather than being required of the form. An author pressing Publish has said
 * when they want it out; making them also type today's date is a second chance
 * to get it wrong, and a published post with no date sorts unpredictably in
 * every list that orders by it.
 */
function normalizeInput(data: Record<string, unknown>, viewerId: string | null): void {
  if (data.tags !== undefined) data.tags = sanitizeTags(data.tags);

  if (typeof data.body === 'string' || data.body === null) {
    data.readingMinutes = readingMinutesFor(data.body as string | null);
  }

  const status = data.status;
  if (status === 'published' && !data.liveAt) {
    data.liveAt = new Date().toISOString();
  }
  /*
   * Going back to draft CLEARS the date. Leaving it would make a re-published
   * post claim it had been out since the first time, and the archive would show
   * it in a position readers had never seen it in.
   */
  if (status === 'draft') data.liveAt = null;

  // Never taken from the body: the author is whoever is holding the token.
  if (viewerId) data.authorUserId = viewerId;
}

export default factories.createCoreController('api::blog-post.blog-post', ({ strapi }) => ({
  /**
   * `GET /blog-posts` — the archive, narrowed to this viewer.
   *
   * The scope is AND'd onto whatever filters the caller sent rather than
   * replacing them, so the blog's own category and tag facets keep working
   * while a caller cannot widen past the scope by sending `filters[status]`.
   */
  async find(ctx: Context) {
    if (!canManage(ctx)) {
      const query = ctx.query as Record<string, unknown>;
      const scope = publicPostFilter();
      query.filters = query.filters ? { $and: [query.filters, scope] } : scope;
    }
    return super.find(ctx);
  },

  /** `GET /blog-posts/:id` — 404s on anything not yet public. */
  async findOne(ctx: Context) {
    const documentId = ctx.params.id as string | undefined;
    if (!documentId) throw new NotFoundError('Post not found');

    if (!canManage(ctx)) {
      const post = (await strapi.documents('api::blog-post.blog-post').findOne({
        documentId,
        fields: ['status', 'liveAt', 'archivedAt'],
      })) as Record<string, unknown> | null;

      if (!post || !isPubliclyVisible(post)) throw new NotFoundError('Post not found');
    }

    return super.findOne(ctx);
  },

  async create(ctx: Context) {
    const body = ctx.request.body as { data?: Record<string, unknown> } | undefined;
    if (body?.data) normalizeInput(body.data, getViewer(ctx)?.id ?? null);
    return super.create(ctx);
  },

  /**
   * ⚠️ The author is NOT rewritten on update.
   *
   * A Content Manager fixing a typo in someone else's post is an edit, not a
   * change of byline. Only `create` stamps it.
   */
  async update(ctx: Context) {
    const body = ctx.request.body as { data?: Record<string, unknown> } | undefined;
    if (body?.data) normalizeInput(body.data, null);
    return super.update(ctx);
  },
}));
