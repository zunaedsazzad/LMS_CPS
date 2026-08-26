/**
 * Attempt data. Signed-in callers only; ownership is bound per request in the
 * handlers that read and write it.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::is-authenticated'];

export default factories.createCoreRouter('api::assessment-response.assessment-response', {
  config: {
    find: { policies },
    findOne: { policies },
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});
