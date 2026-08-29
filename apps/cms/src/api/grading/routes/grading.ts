/**
 * Grading routes.
 *
 * Only authentication is asserted here. The real gate is `grading.manage` on
 * the course each handler resolves from the row it was asked about — a policy
 * cannot do it, because at policy time the course is not yet known.
 */
const policies = ['global::is-authenticated'];

export default {
  routes: [
    {
      method: 'GET',
      path: '/grading/placements',
      handler: 'grading.placements',
      config: { policies },
    },
    {
      method: 'GET',
      path: '/lesson-items/:documentId/roster',
      handler: 'grading.roster',
      config: { policies },
    },
    {
      method: 'GET',
      path: '/grading/attempts/:documentId',
      handler: 'grading.attempt',
      config: { policies },
    },
    {
      method: 'PUT',
      path: '/grading/responses/:documentId',
      handler: 'grading.gradeResponse',
      config: { policies },
    },
    {
      method: 'POST',
      path: '/grading/attempts/:documentId/publish',
      handler: 'grading.publishAttempt',
      config: { policies },
    },
    {
      method: 'POST',
      path: '/lesson-items/:documentId/publish-results',
      handler: 'grading.publishPlacement',
      config: { policies },
    },
  ],
};
