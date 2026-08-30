/**
 * The content library.
 *
 * A row is **either uploaded bytes or a pasted address, never both and never
 * neither** — that invariant is enforced here, and everything downstream leans
 * on it. `lib/curriculum.ts` resolves an item's URL as `sourceUrl ?? asset.url`
 * and stamps `urlSource` from which one it found; a row carrying both would
 * report itself as external while its bytes sat unreferenced, and a row
 * carrying neither is an entry nobody can open.
 *
 * ⚠️ **A `sourceUrl` is never fetched by this server.** It is embedded or
 * linked client-side. The content proxy exists to keep a stored asset's storage
 * path off the browser; a public third-party URL has no such need, and pointing
 * the proxy at an author-supplied address would make it a server-side request
 * forgery primitive. The proxy refuses anything that is not an upload — see
 * `apps/web/src/app/api/courses/[courseId]/items/[itemId]/content/route.ts`.
 */
import { factories } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

const { ValidationError } = errors;

/** Only these may be stored. `javascript:` and `data:` are script execution. */
const SAFE_PROTOCOLS = new Set(['http:', 'https:']);

function readSourceUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw) return null;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ValidationError('That does not look like a full web address');
  }
  if (!SAFE_PROTOCOLS.has(parsed.protocol)) {
    throw new ValidationError('A link must start with http:// or https://');
  }
  return parsed.toString();
}

/**
 * Normalises the pair and refuses the two impossible states.
 *
 * `existing` carries what the row already holds, so an update that touches only
 * the title is judged against the whole row rather than against an empty body.
 */
function assertExactlyOneSource(
  data: Record<string, unknown>,
  existing: { hasAsset: boolean; hasUrl: boolean } = { hasAsset: false, hasUrl: false }
): void {
  if ('sourceUrl' in data) data.sourceUrl = readSourceUrl(data.sourceUrl);

  const hasUrl = 'sourceUrl' in data ? Boolean(data.sourceUrl) : existing.hasUrl;
  const hasAsset = 'asset' in data ? Boolean(data.asset) : existing.hasAsset;

  if (hasUrl && hasAsset) {
    throw new ValidationError('A library entry is either an upload or a link, not both');
  }
  if (!hasUrl && !hasAsset) {
    throw new ValidationError('A library entry needs a file or a link');
  }
}

export default factories.createCoreController(
  'api::library-file.library-file',
  ({ strapi }) => ({
    async create(ctx: Context) {
      const body = ctx.request.body as { data?: Record<string, unknown> } | undefined;
      if (body?.data) assertExactlyOneSource(body.data);
      return super.create(ctx);
    },

    async update(ctx: Context) {
      const body = ctx.request.body as { data?: Record<string, unknown> } | undefined;
      if (!body?.data) return super.update(ctx);

      const documentId = ctx.params.id as string | undefined;
      const current = documentId
        ? ((await strapi.documents('api::library-file.library-file').findOne({
            documentId,
            fields: ['sourceUrl'],
            populate: { asset: { fields: ['url'] } },
          })) as { sourceUrl?: string | null; asset?: unknown } | null)
        : null;

      assertExactlyOneSource(body.data, {
        hasAsset: Boolean(current?.asset),
        hasUrl: Boolean(current?.sourceUrl),
      });

      return super.update(ctx);
    },
  })
);
