/** The author-only reads that the generated CRUD cannot serve. */
const policies = ['global::can-author-content'];

export default {
  routes: [
    // Before the `:documentId` routes: `library` is a literal segment, and a
    // parameterised route declared first would swallow it.
    {
      method: 'GET',
      path: '/assessments/library',
      handler: 'assessment.library',
      config: { policies },
    },
    {
      method: 'GET',
      path: '/assessments/:documentId/builder',
      handler: 'assessment.builder',
      config: { policies },
    },
    {
      method: 'GET',
      path: '/assessments/:documentId/placements',
      handler: 'assessment.placements',
      config: { policies },
    },
    {
      method: 'GET',
      path: '/assessments/:documentId/deletion-impact',
      handler: 'assessment.deletionImpact',
      config: { policies },
    },
  ],
};
