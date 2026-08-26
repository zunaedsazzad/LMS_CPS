import type { Core } from '@strapi/strapi';
import type { Context } from 'koa';

import { getViewer } from '../lib/guards';

/**
 * Admin only.
 *
 * Guards user administration and staff assignment. Granting someone access to a
 * course is a platform-membership decision, not an act of running the course —
 * which is why there is deliberately no capability an instructor could hold to
 * reach these routes.
 */
export default (policyContext: { request: Context['request']; state: Context['state'] }) => {
  const viewer = getViewer(policyContext as unknown as Context);
  return viewer?.role === 'admin';
};
