/**
 * Completion marks. Signed-in callers only; the web layer scopes every read and
 * write to the caller's own `userId`.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::is-authenticated'];

export default factories.createCoreRouter('api::lesson-item-progress.lesson-item-progress', {
  config: {
    find: { policies },
    findOne: { policies },
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});
