import type { Context } from 'koa';

import { getViewer } from '../lib/guards';

/**
 * Admin or Content Manager.
 *
 * Flat, like `can-create-course`, and for the same reason: an Instructor must
 * never inherit the blog from sitting below a Content Manager in some ordering.
 * The blog is the platform's own voice, not a course's — which is exactly why
 * it is the one authoring surface an instructor does not reach, however many
 * courses they staff.
 */
export default (policyContext: { request: Context['request']; state: Context['state'] }) => {
  const viewer = getViewer(policyContext as unknown as Context);
  return viewer?.role === 'admin' || viewer?.role === 'content_manager';
};
