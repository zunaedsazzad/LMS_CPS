/**
 * The roster.
 *
 * Reads stay open to any signed-in user because a learner needs their own
 * enrollments to build "my courses" — the web layer always filters by `userId`.
 * Writes are additionally gated on `enrollments.manage` per course by the
 * handler that calls this; the policy here only establishes a signed-in caller.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::is-authenticated'];

export default factories.createCoreRouter('api::course-enrollment.course-enrollment', {
  config: {
    find: { policies },
    findOne: { policies },
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});
