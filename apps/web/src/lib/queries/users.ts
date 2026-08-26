import "server-only";

import { Pool } from "pg";

import { env } from "@/lib/env";
import type { UserRole } from "@/lib/permissions";
import type { PlatformUser } from "@/lib/types";

/**
 * Users live in Better Auth's own `public.user` table, not in Strapi, so this
 * is the one place the web app queries Postgres directly.
 *
 * A module-level pool, deliberately: Next.js reuses the module across requests,
 * and building a pool per request would exhaust Postgres' connection limit
 * under any real load.
 */
const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
  max: 5,
});

interface UserRow {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: string | null;
  createdAt: Date;
}

function toUser(row: UserRow): PlatformUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    image: row.image,
    role: row.role ?? "student",
    createdAt: row.createdAt.toISOString(),
  };
}

export interface ListUsersOptions {
  search?: string | null;
  role?: UserRole | null;
  page?: number;
  pageSize?: number;
}

export async function listUsers({
  search = null,
  role = null,
  page = 1,
  pageSize = 20,
}: ListUsersOptions = {}): Promise<{ users: PlatformUser[]; total: number }> {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (search) {
    // Bound parameters, never interpolation — the value comes straight from a
    // query string.
    values.push(`%${search}%`);
    conditions.push(`(name ILIKE $${values.length} OR email ILIKE $${values.length})`);
  }
  if (role) {
    values.push(role);
    conditions.push(`role = $${values.length}`);
  }

  const where = conditions.length > 0 ? `where ${conditions.join(" and ")}` : "";

  const totalResult = await pool.query<{ count: string }>(
    `select count(*)::text as count from "user" ${where}`,
    values,
  );

  values.push(pageSize, (page - 1) * pageSize);

  const result = await pool.query<UserRow>(
    /*
     * The `id` tiebreaker is not decoration: two users created in the same
     * millisecond sort equal, and without it one of them can swap between
     * pages — shown twice, or never.
     */
    `select id, name, email, image, role, "createdAt"
       from "user" ${where}
      order by "createdAt" desc, id desc
      limit $${values.length - 1} offset $${values.length}`,
    values,
  );

  return {
    users: result.rows.map(toUser),
    total: Number.parseInt(totalResult.rows[0]?.count ?? "0", 10),
  };
}

export async function getUserById(id: string): Promise<PlatformUser | null> {
  const result = await pool.query<UserRow>(
    `select id, name, email, image, role, "createdAt" from "user" where id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? toUser(row) : null;
}

/**
 * Changes a user's role.
 *
 * `RETURNING` distinguishes "updated" from "no such user": an UPDATE matching
 * nothing succeeds, and reporting that as done would tell an admin they had
 * promoted someone who is still locked out.
 */
export async function setUserRole(id: string, role: UserRole): Promise<PlatformUser | null> {
  const result = await pool.query<UserRow>(
    `update "user" set role = $1, "updatedAt" = now()
      where id = $2
      returning id, name, email, image, role, "createdAt"`,
    [role, id],
  );
  const row = result.rows[0];
  return row ? toUser(row) : null;
}

/** Resolves a set of ids in one query. Unknown ids are simply absent. */
export async function listUsersByIds(ids: string[]): Promise<PlatformUser[]> {
  if (ids.length === 0) return [];
  const result = await pool.query<UserRow>(
    `select id, name, email, image, role, "createdAt" from "user" where id = any($1)`,
    [ids],
  );
  return result.rows.map(toUser);
}

/** Every user holding a role, for staff pickers. */
export async function listUsersByRole(role: UserRole): Promise<PlatformUser[]> {
  const result = await pool.query<UserRow>(
    `select id, name, email, image, role, "createdAt"
       from "user" where role = $1 order by name nulls last, email`,
    [role],
  );
  return result.rows.map(toUser);
}

/** How many admins exist — used to refuse demoting the last one. */
export async function countAdmins(): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `select count(*)::text as count from "user" where role = 'admin'`,
  );
  return Number.parseInt(result.rows[0]?.count ?? "0", 10);
}
