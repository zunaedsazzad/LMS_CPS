/**
 * The roster — reads only.
 *
 * ⚠️ `create`, `update` and `delete` are deliberately absent, so they 405.
 *
 * They used to be generated CRUD behind `is-authenticated` with a bare
 * controller, which meant the row's `userId`, `status` and `course` all came
 * from the request body: any signed-in caller could enrol themselves into a
 * private or full course, enrol somebody else, promote a `pending` row to
 * `active`, or delete another learner's enrollment. The router's own comment
 * claimed the capability was "checked by the handler that calls this" — no such
 * handler existed. This is the same hole `lesson-item-progress` was rewritten
 * to close, and the fix is the same: purpose-built handlers that take the owner
 * from the session and resolve the capability from the course. See
 * `../controllers/course-enrollment.ts` and `./enrollment-actions.ts`.
 *
 * Reads stay open to any signed-in caller because a learner needs their own
 * enrollments to build "my courses"; the controller pins a student's `find` to
 * their own `userId` so that is all they can get.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::is-authenticated'];

export default factories.createCoreRouter('api::course-enrollment.course-enrollment', {
  only: ['find', 'findOne'],
  config: {
    find: { policies },
    findOne: { policies },
  },
});
