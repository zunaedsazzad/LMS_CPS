import type { Core } from '@strapi/strapi';
import type { Context } from 'koa';

import { getViewer } from '../lib/guards';
import { hasGlobalCapability } from '../lib/permissions';

/**
 * Platform-level `curriculum.manage`.
 *
 * Gates every content-library and assessment-library route: list, create, read,
 * patch, delete, placements and deletion-impact. Admins and Content Managers
 * pass by role; an Instructor passes if at least one course they staff carries
 * the capability, because the library is a single shared pool rather than a
 * per-course one.
 *
 * Learners never reach these routes at all — they see content only through a
 * course's curriculum, where the per-item ladder applies.
 */
export default async (
  policyContext: { request: Context['request']; state: Context['state'] },
  _config: unknown,
  { strapi }: { strapi: Core.Strapi }
) => {
  const viewer = getViewer(policyContext as unknown as Context);
  if (!viewer) return false;
  return hasGlobalCapability(strapi, viewer, 'curriculum.manage');
};
