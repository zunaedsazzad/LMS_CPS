/**
 * Staff grants.
 *
 * **Writes are Admin only.** Granting someone access to a course is a
 * membership decision about the platform, not an act of running the course —
 * so there is deliberately no capability an instructor could hold to widen
 * their own or each other's access.
 *
 * **Reads are open to any signed-in user**, and that is load-bearing rather
 * than lax: resolving what an instructor may do means reading their own grants,
 * so an admin-only read would leave every instructor unable to establish their
 * own capabilities — the content library would refuse them not because they
 * lack the capability but because the lookup itself 403'd. Callers always scope
 * by `userId` or by course. A grant carries no secret: who teaches a course is
 * shown on the course page.
 */
import { factories } from '@strapi/strapi';

export default factories.createCoreRouter('api::course-staff.course-staff', {
  config: {
    find: { policies: ['global::is-authenticated'] },
    findOne: { policies: ['global::is-authenticated'] },
    create: { policies: ['global::is-admin'] },
    update: { policies: ['global::is-admin'] },
    delete: { policies: ['global::is-admin'] },
  },
});
