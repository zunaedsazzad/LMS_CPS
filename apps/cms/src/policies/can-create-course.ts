import type { Context } from 'koa';

import { getViewer } from '../lib/guards';

/**
 * Admin or Content Manager.
 *
 * Not a role floor: an Instructor must never inherit course creation from
 * sitting below a Content Manager in some ordering. These two roles hold it,
 * nobody else does.
 */
export default (policyContext: { request: Context['request']; state: Context['state'] }) => {
  const viewer = getViewer(policyContext as unknown as Context);
  return viewer?.role === 'admin' || viewer?.role === 'content_manager';
};
