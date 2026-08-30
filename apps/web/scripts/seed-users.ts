/**
 * Creates the demo cast: the ten named accounts plus the filler learners that
 * make the platform's numbers mean anything.
 *
 * Two halves, because two different rules apply:
 *
 * 1. **The account itself** goes through `auth.api.signUpEmail`, never through
 *    SQL. The password has to be hashed by the same code that will verify it,
 *    and that algorithm is Better Auth's business — an INSERT with a hash this
 *    script invented would create accounts that cannot sign in.
 * 2. **`role` and the profile columns** go through SQL, because they are all
 *    declared `input: false` in `src/lib/auth.ts` and are deliberately
 *    unreachable from a sign-up payload. `scripts/set-role.ts` writes `role`
 *    the same way for the same reason.
 *
 * Idempotent: an existing email is left signed-up and only has its role and
 * profile refreshed, so re-running never duplicates anyone.
 *
 *   npm run seed:users
 *   npm run seed:users -- --only-named   skip the forty filler learners
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const onlyNamed = process.argv.includes("--only-named");

  // Imported after env is loaded — `src/lib/env.ts` throws on missing vars.
  const { Pool } = await import("pg");
  const { betterAuth } = await import("better-auth");
  const { authOptions } = await import("../src/lib/auth");
  const { env } = await import("../src/lib/env");
  const { serializeInstructorProfile } = await import("../src/lib/instructor-profile");
  const { ALL_PEOPLE, NAMED_PEOPLE, SEED_PASSWORD } = await import("./seed-data/people");

  /*
   * The app's own config, minus `nextCookies()`.
   *
   * That plugin's after-hook fires on every call and reaches for `cookies()`
   * from `next/headers`, which does not exist outside a request. It does
   * swallow the resulting error — but by matching the message text, which is a
   * cross-major dependency this script has no reason to take. Nothing here
   * wants a cookie.
   *
   * `emailAndPassword.autoSignIn` is deliberately left ON. With it off,
   * better-auth answers a duplicate email with a *synthetic success* carrying
   * an id that is not in the database; with it on, a duplicate throws. Loud
   * beats silent in a seed — though the existence check below means we should
   * never reach either path.
   */
  const auth = betterAuth({
    ...authOptions,
    plugins: authOptions.plugins.filter((plugin) => plugin.id !== "next-cookies"),
  });

  const people = onlyNamed ? NAMED_PEOPLE : ALL_PEOPLE;

  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
    max: 1,
  });

  let created = 0;
  let updated = 0;
  /*
   * `autoSignIn: true` means every sign-up also opens a session. That is right
   * for a person at a form and wrong for a script: a seed run would otherwise
   * leave fifty live sessions belonging to nobody. Collected here and deleted
   * at the end — only the ones this run opened, never a real login.
   */
  const signedUpIds: string[] = [];

  try {
    for (const person of people) {
      const existing = await pool.query<{ id: string }>(
        `select id from "user" where lower(email) = lower($1)`,
        [person.email],
      );

      let userId = existing.rows[0]?.id ?? null;

      if (userId) {
        updated += 1;
      } else {
        const result = await auth.api.signUpEmail({
          body: { email: person.email, password: SEED_PASSWORD, name: person.name },
        });
        userId = result.user.id;
        signedUpIds.push(userId);
        created += 1;
      }

      /*
       * The profile columns hold JSON as text, and the reader parses them again
       * on the way out. Serialising through the shared module rather than
       * `JSON.stringify` is what keeps a seeded profile identical to one typed
       * into the editor — same caps, same dropped-unsafe-URL rule.
       */
      const profile = serializeInstructorProfile({
        qualifications: person.qualifications ?? [],
        skills: person.skills ?? [],
        socialLinks: person.socialLinks ?? [],
      });

      await pool.query(
        `update "user"
            set role = $1,
                name = $2,
                bio = $3,
                qualifications = $4,
                skills = $5,
                "socialLinks" = $6,
                "updatedAt" = now()
          where id = $7`,
        [
          person.role,
          person.name,
          person.bio ?? null,
          profile.qualifications ?? "[]",
          profile.skills ?? "[]",
          profile.socialLinks ?? "[]",
          userId,
        ],
      );
    }

    if (signedUpIds.length > 0) {
      await pool.query(`delete from session where "userId" = any($1::text[])`, [signedUpIds]);
    }

    const { rows } = await pool.query<{ role: string; count: string }>(
      `select role, count(*)::text as count from "user" group by role order by role`,
    );

    console.log(`\nAccounts: ${created} created, ${updated} already existed.`);
    for (const row of rows) console.log(`  ${row.role.padEnd(16)} ${row.count}`);
    console.log(`\nEveryone's password is "${SEED_PASSWORD}".`);
    console.log("Next: npm run seed:content");
  } finally {
    await pool.end();
  }
}

main()
  /*
   * Two pools are open — this script's, and the module-level one in
   * `src/lib/auth.ts` that `authOptions.database` is. An idle pg pool holds the
   * event loop open, which is why `scripts/migrate.ts` exits explicitly too.
   */
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
