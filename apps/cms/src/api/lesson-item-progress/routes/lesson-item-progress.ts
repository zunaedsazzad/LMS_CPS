/**
 * Completion marks — two handlers, no generated CRUD.
 *
 * ⚠️ The core router is deliberately NOT used. It exposed create/update/delete
 * behind `is-authenticated` with an unmodified controller, so `userId` came
 * straight from the request body: any signed-in caller could mark items complete
 * for anybody, and `find` would list every learner's progress. Both handlers
 * below derive the owner from the session instead.
 */
const policies = ['global::is-authenticated'];

export default {
  routes: [
    {
      method: 'POST',
      path: '/lesson-items/:documentId/progress',
      handler: 'lesson-item-progress.mark',
      config: { policies },
    },
    {
      method: 'DELETE',
      path: '/lesson-items/:documentId/progress',
      handler: 'lesson-item-progress.unmark',
      config: { policies },
    },
    /*
     * A staff-only READ of other people's marks, for the deletion-impact count
     * ("this will erase 24 students' completions"). Gated on `curriculum.manage`
     * rather than `is-authenticated` — the previous open read let any learner
     * enumerate the whole platform's progress. There is deliberately no matching
     * write: the two handlers above are the only way a row is created.
     */
    {
      method: 'GET',
      path: '/lesson-item-progresses',
      handler: 'lesson-item-progress.find',
      config: { policies: ['global::can-author-content'] },
    },
  ],
};
