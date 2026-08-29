/**
 * Blog post routes.
 *
 * `find` and `findOne` are left open so the public blog renders for signed-out
 * visitors; the controller narrows what each viewer actually sees. A draft or a
 * post scheduled for next week 404s for everyone but the people who may manage
 * it — 404 and not 403, because an unpublished post must not confirm its own
 * existence, and least of all its slug.
 *
 * Writes are Admin or Content Manager. There is deliberately no capability an
 * instructor could hold: the blog is the platform's voice, not a course's.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::can-manage-blog'];

export default factories.createCoreRouter('api::blog-post.blog-post', {
  config: {
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});
