/** Assessment library — same gate as the content library (content-library.md §10). */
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
