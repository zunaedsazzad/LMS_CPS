/**
 * Content-library routes — every one behind platform-level `curriculum.manage`.
 *
 * Including the reads: a learner has no business enumerating the library, and
 * reaches content only through a course's curriculum where the per-item access
 * ladder applies.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::can-author-content'];

export default factories.createCoreRouter('api::library-file.library-file', {
  config: {
    find: { policies },
    findOne: { policies },
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});
