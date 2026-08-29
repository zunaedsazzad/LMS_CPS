/**
 * Attempt routes.
 *
 * The generated CRUD is NOT exposed. An attempt carries a snapshot with every
 * answer key in it, so a generic `GET /assessment-attempts/:id` would be a way
 * to read the paper before sitting it. Every route below is a purpose-built
 * handler that returns a projection.
 */
export default {
  routes: [
    {
      method: 'POST',
      path: '/lesson-items/:documentId/attempt',
      handler: 'assessment-attempt.start',
      config: { policies: ['global::is-authenticated'] },
    },
    {
      method: 'GET',
      path: '/lesson-items/:documentId/attempt',
      handler: 'assessment-attempt.current',
      config: { policies: ['global::is-authenticated'] },
    },
    {
      // Staff read the paper here instead of sitting it. Same projection as a
      // taker's, so the key still cannot leave; no row is written.
      method: 'GET',
      path: '/lesson-items/:documentId/preview',
      handler: 'assessment-attempt.preview',
      config: { policies: ['global::is-authenticated'] },
    },
    {
      method: 'PUT',
      path: '/assessment-attempts/:documentId/responses',
      handler: 'assessment-attempt.saveResponse',
      config: { policies: ['global::is-authenticated'] },
    },
    {
      method: 'POST',
      path: '/assessment-attempts/:documentId/submit',
      handler: 'assessment-attempt.submit',
      config: { policies: ['global::is-authenticated'] },
    },
    {
      method: 'GET',
      path: '/assessment-attempts/:documentId/result',
      handler: 'assessment-attempt.result',
      config: { policies: ['global::is-authenticated'] },
    },
  ],
};
