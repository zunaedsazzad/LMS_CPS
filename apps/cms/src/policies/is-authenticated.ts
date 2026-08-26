import type { Context } from 'koa';

import { getViewer } from '../lib/guards';

/** A valid session, any role. */
export default (policyContext: { request: Context['request']; state: Context['state'] }) => {
  return Boolean(getViewer(policyContext as unknown as Context));
};
