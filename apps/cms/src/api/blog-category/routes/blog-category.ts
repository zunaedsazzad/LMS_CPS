/**
 * Blog category routes.
 *
 * Reads are open: a category is a shelf label, published the moment it exists,
 * and the public archive's facet bar needs the whole list to offer a filter the
 * current page cannot already show.
 *
 * Writes are Admin or Content Manager, the same set that writes posts.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::can-manage-blog'];

export default factories.createCoreRouter('api::blog-category.blog-category', {
  config: {
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});
