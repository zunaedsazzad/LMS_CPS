/**
 * The shaped curriculum read.
 *
 * ⚠️ Authentication is left ON. `auth: false` would skip the auth middleware
 * entirely, so `ctx.state.betterAuth` is never populated and EVERY caller —
 * including an admin — arrives anonymous. The controller would then shape the
 * tree for a stranger and hand staff an empty curriculum.
 *
 * Anonymous access is granted the other way instead: `bootstrap()` gives the
 * Public role this action, so a signed-out visitor authenticates as Public and
 * a signed-in one authenticates through the Better Auth strategy. Both reach
 * the controller, which then shapes for whoever they actually are.
 */
export default {
  routes: [
    {
      method: 'GET',
      path: '/courses/:documentId/curriculum',
      handler: 'course.curriculum',
    },
  ],
};
