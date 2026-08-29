/**
 * Staff grants.
 *
 * ⚠️ **`permissions` is sanitised on the way in**, not only on the way out.
 *
 * It is a JSON column written verbatim from a client form. Reading it through
 * `sanitizeCapabilityKeys` keeps an unknown value from ever *granting*
 * anything, but it does not keep one from being stored — and a column holding
 * keys that no longer exist is a column nobody can audit. Sanitising both ends
 * means what is in the row is exactly what was granted, in canonical order.
 *
 * Writes stay Admin-only (see the router). Assigning staff is a membership
 * decision about the platform, not an act of running a course, which is why
 * there is deliberately no capability an instructor could hold to widen their
 * own or each other's access.
 */
import { factories } from '@strapi/strapi';
import type { Context } from 'koa';

import { sanitizeCapabilityKeys } from '../../../lib/capabilities';

/** Rewrites `data.permissions` in place, when the request carries one. */
function sanitizeBody(ctx: Context): void {
  const body = ctx.request.body as { data?: Record<string, unknown> } | undefined;
  if (!body?.data || body.data.permissions === undefined) return;
  body.data.permissions = sanitizeCapabilityKeys(body.data.permissions);
}

export default factories.createCoreController('api::course-staff.course-staff', () => ({
  async create(ctx: Context) {
    sanitizeBody(ctx);
    return super.create(ctx);
  },

  async update(ctx: Context) {
    sanitizeBody(ctx);
    return super.update(ctx);
  },
}));
