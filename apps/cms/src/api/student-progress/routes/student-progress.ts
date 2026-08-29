/**
 * Progress reads.
 *
 * Only authentication is asserted at the route. Who may read WHOSE progress is
 * decided inside each handler, against the student named in the path — a policy
 * cannot do it, because at policy time neither the student nor their courses are
 * known.
 */
const policies = ['global::is-authenticated'];

export default {
  routes: [
    {
      method: 'GET',
      path: '/student-progress/:userId',
      handler: 'student-progress.summary',
      config: { policies },
    },
    {
      method: 'GET',
      path: '/student-progress/:userId/heatmap',
      handler: 'student-progress.heatmap',
      config: { policies },
    },
    {
      method: 'GET',
      path: '/student-progress/:userId/activity',
      handler: 'student-progress.activity',
      config: { policies },
    },
    {
      method: 'GET',
      path: '/student-progress/:userId/results',
      handler: 'student-progress.results',
      config: { policies },
    },
    {
      method: 'GET',
      path: '/courses/:documentId/student-progress',
      handler: 'student-progress.courseRoster',
      config: { policies },
    },
  ],
};
