/**
 * Assessment-library routes — every one behind platform-level `curriculum.manage`.
 *
 * Including the reads, for the same reason the content library gates its own: a
 * learner has no business enumerating the question bank, and reaches an
 * assessment only by sitting a placement of it.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::can-author-content'];

export default factories.createCoreRouter('api::assessment.assessment', {
  config: {
    find: { policies },
    findOne: { policies },
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});
