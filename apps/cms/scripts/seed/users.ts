/**
 * The Better Auth roster, read from the CMS.
 *
 * Strapi stores only opaque `userId` strings — who someone is lives in Better
 * Auth's `public."user"` table in the same Postgres database. The seed needs
 * real ids for staff grants, enrolments, progress and post authorship, so this
 * is the one place the CMS reads that table.
 *
 * ⚠️ **`public."user"` is schema-qualified on purpose.** `@strapi/database`'s
 * postgres dialect runs `SET search_path TO "strapi"` on every pooled
 * connection, so an unqualified `"user"` resolves to `strapi.user`, which does
 * not exist. Narrowing the search path does not revoke cross-schema access, and
 * both apps connect with the same credentials.
 */
import type { Core } from '@strapi/strapi';

export interface SeedUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
}

export interface Roster {
  byEmail: Map<string, SeedUser>;
  /** Everyone on `role = 'student'`, oldest account first. The learner pool. */
  students: SeedUser[];
}

export async function loadRoster(strapi: Core.Strapi): Promise<Roster> {
  const { rows } = (await strapi.db.connection.raw(
    'select id, email, name, role from public."user" order by "createdAt"'
  )) as { rows: SeedUser[] };

  const byEmail = new Map<string, SeedUser>();
  for (const row of rows) byEmail.set(row.email.toLowerCase(), row);

  return {
    byEmail,
    students: rows.filter((row) => row.role === 'student'),
  };
}

/**
 * One account, loudly.
 *
 * A missing email means `seed:users` has not run, and continuing would write
 * rows keyed to `undefined` that no screen could ever resolve back to a person.
 */
export function requireUser(roster: Roster, email: string): SeedUser {
  const user = roster.byEmail.get(email.toLowerCase());
  if (!user) {
    throw new Error(`No account for ${email}. Run \`npm run seed:users\` first.`);
  }
  return user;
}
