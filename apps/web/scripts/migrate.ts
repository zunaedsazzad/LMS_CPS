/**
 * Applies Better Auth's schema to Postgres.
 *
 * This exists instead of `@better-auth/cli migrate` because the published CLI
 * bundles its own (older) copy of better-auth — at the time of writing it ships
 * 1.4.x while this app runs 1.7.x — so it generates a schema missing columns the
 * running app requires. Importing `getMigrations` from the app's own dependency
 * keeps the schema and the runtime permanently in lockstep.
 *
 *   npm run auth:migrate        apply the changes
 *   npm run auth:migrate -- --dry   print the SQL without touching the database
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  /*
   * Both spellings, deliberately.
   *
   * npm rewrites a bare `--dry` into `--dry-run` before it reaches the script
   * (it warns, but on stderr, in the middle of its own output). Checking only
   * for `--dry` therefore means `npm run auth:migrate -- --dry` APPLIES the
   * migration while the user is expecting a preview. A flag that silently does
   * the opposite of what it says is the worst kind, so accept both.
   */
  const dryRun = process.argv.includes("--dry") || process.argv.includes("--dry-run");

  // Imported after env is loaded — `src/lib/env.ts` throws on missing vars.
  const { authOptions } = await import("../src/lib/auth");
  const { getMigrations } = await import("better-auth/db/migration");

  const { toBeCreated, toBeAdded, unsafeChanges, runMigrations, compileMigrations } =
    await getMigrations(authOptions, { throwOnUnsafe: !dryRun });

  if (toBeCreated.length === 0 && toBeAdded.length === 0) {
    console.log("Database is already up to date.");
    return;
  }

  for (const { table, fields } of toBeCreated) {
    console.log(`create table ${table} (${Object.keys(fields).join(", ")})`);
  }
  for (const { table, fields } of toBeAdded) {
    console.log(`alter table ${table} add ${Object.keys(fields).join(", ")}`);
  }

  if (unsafeChanges.length > 0) {
    console.warn("\nSkipped as unsafe:");
    for (const change of unsafeChanges) console.warn(`  - ${change}`);
  }

  if (dryRun) {
    console.log(`\n${await compileMigrations()}`);
    return;
  }

  await runMigrations();
  console.log("\nMigration complete.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
