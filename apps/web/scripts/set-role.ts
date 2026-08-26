/**
 * Promotes a user to a platform role.
 *
 * `role` is declared `input: false` on the Better Auth user, so it can never be
 * set from a sign-up payload — promotion is deliberately a trusted server-side
 * operation. That leaves a bootstrap problem: the very first Admin has nobody
 * to promote them. This script is that door.
 *
 * After the first Admin exists, use the dashboard's Users panel instead; it
 * writes through the same column with the same validation.
 *
 *   npm run set-role -- someone@example.com admin
 *   npm run set-role -- --list
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  // Imported after env is loaded — `src/lib/env.ts` throws on missing vars.
  const { Pool } = await import("pg");
  const { env } = await import("../src/lib/env");
  const { USER_ROLES, isUserRole } = await import("../src/lib/permissions");

  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
    max: 1,
  });

  try {
    if (process.argv.includes("--list")) {
      const { rows } = await pool.query<{ email: string; name: string | null; role: string }>(
        `select email, name, role from "user" order by role, email`,
      );
      if (rows.length === 0) {
        console.log("No users yet. Sign one up at /sign-up first.");
        return;
      }
      const width = Math.max(...rows.map((row) => row.email.length));
      for (const row of rows) {
        console.log(`${row.email.padEnd(width)}  ${row.role.padEnd(16)}${row.name ?? ""}`);
      }
      return;
    }

    const [email, role] = process.argv.slice(2);

    if (!email || !role) {
      console.error("Usage: npm run set-role -- <email> <role>");
      console.error(`       npm run set-role -- --list\n`);
      console.error(`Roles: ${USER_ROLES.join(" | ")}`);
      process.exitCode = 1;
      return;
    }

    if (!isUserRole(role)) {
      console.error(`Unknown role "${role}". Expected one of: ${USER_ROLES.join(", ")}`);
      process.exitCode = 1;
      return;
    }

    // RETURNING is what distinguishes "updated" from "no such user" — an UPDATE
    // that matches nothing succeeds, and reporting that as done would leave
    // someone locked out while believing they had been promoted.
    const { rows } = await pool.query<{ email: string; role: string }>(
      `update "user" set role = $1, "updatedAt" = now() where lower(email) = lower($2) returning email, role`,
      [role, email],
    );

    if (rows.length === 0) {
      console.error(`No user with email "${email}". Sign up first, then re-run this.`);
      process.exitCode = 1;
      return;
    }

    console.log(`${rows[0].email} is now ${rows[0].role}.`);
    console.log("They must sign out and back in — the role is baked into their JWT.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
