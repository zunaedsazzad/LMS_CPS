/**
 * Course routes.
 *
 * `find` and `findOne` are left open so the public catalogue and course pages
 * render for signed-out visitors; the controller narrows what each viewer
 * actually sees (private courses are invisible to outsiders, and a direct hit
 * on one 404s rather than 403s — a private course must not confirm its own
 * existence).
 *
 * Writes are gated here:
 *   create / delete  -> Admin or Content Manager
 *   update           -> the `course.settings` capability, checked per course in
 *                       the controller, because an instructor may hold it on
 *                       one course and not another.
 */
import { factories } from '@strapi/strapi';

export default factories.createCoreRouter('api::course.course', {
  config: {
    create: { policies: ['global::can-create-course'] },
    delete: { policies: ['global::can-create-course'] },
    update: { policies: ['global::is-authenticated'] },
  },
});
