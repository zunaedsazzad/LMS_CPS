export default {
  routes: [
    {
      method: 'PUT',
      path: '/assessment-questions/:documentId/move',
      handler: 'assessment-question.move',
      config: { policies: ['global::can-author-content'] },
    },
  ],
};
