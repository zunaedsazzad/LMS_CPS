/**
 * Raw lesson-item rows — **staff only, reads included**.
 *
 * This is where `isHidden`, `scheduledDate` and the file URL live, so an open
 * read here would let a learner enumerate staff-only items and pull the URL of
 * content the access ladder had just locked. Learners reach items exclusively
 * through `GET /courses/:documentId/curriculum`.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::can-author-content'];

export default factories.createCoreRouter('api::lesson-item.lesson-item', {
  config: {
    find: { policies },
    findOne: { policies },
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});
