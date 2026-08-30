/**
 * Public, granted to the Public role in `src/index.ts`'s bootstrap.
 *
 * ⚠️ Deliberately NOT `config: { auth: false }`. That flag skips the auth
 * middleware entirely, so `ctx.state.betterAuth` is never populated and every
 * caller — including an admin — arrives anonymous. It cost this codebase an
 * empty curriculum once already (see docs/IMPLEMENTATION.md §8.5); anonymous
 * access is granted through the Public role instead.
 *
 * Safe to open because the controller publishes aggregates over public,
 * non-archived courses and nothing else — no names, no addresses, no roster.
 * The tables behind it stay closed.
 */
export default {
  routes: [
    {
      method: 'GET',
      path: '/instructor-directory',
      handler: 'instructor-directory.directory',
    },
    {
      method: 'GET',
      path: '/instructor-directory/:userId',
      handler: 'instructor-directory.profile',
    },
  ],
};
