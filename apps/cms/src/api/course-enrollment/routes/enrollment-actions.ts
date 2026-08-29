/**
 * Enrollment writes, as three named actions rather than generated CRUD.
 *
 * Each one answers a different question about who is acting: `enroll` is a
 * learner joining, `createForStudent` is staff placing someone on the roster,
 * and `setStatus` is staff pausing or removing them. Collapsing those into one
 * `POST /course-enrollments` is what let the body decide all three.
 */
const policies = ['global::is-authenticated'];

export default {
  routes: [
    {
      method: 'POST',
      path: '/courses/:documentId/enroll',
      handler: 'course-enrollment.enroll',
      config: { policies },
    },
    {
      method: 'POST',
      path: '/courses/:documentId/enrollments',
      handler: 'course-enrollment.createForStudent',
      config: { policies },
    },
    {
      method: 'PUT',
      path: '/course-enrollments/:documentId/status',
      handler: 'course-enrollment.setStatus',
      config: { policies },
    },
  ],
};
