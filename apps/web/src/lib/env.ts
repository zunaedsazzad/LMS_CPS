/**
 * Server-only environment access.
 *
 * Never import this from a Client Component — `process.env` lookups by
 * dynamic key are not inlined by Next.js and the values here are secrets.
 * Public values live in `src/lib/config.ts` instead.
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. Copy .env.example to .env.local and fill it in.`,
    );
  }
  return value;
}

function optional(name: string, fallback: string): string {
  return process.env[name] || fallback;
}

export const env = {
  DATABASE_URL: required("DATABASE_URL"),
  /** Supabase requires TLS. Set to "false" only for a local Postgres. */
  DATABASE_SSL: optional("DATABASE_SSL", "true") !== "false",
  BETTER_AUTH_SECRET: required("BETTER_AUTH_SECRET"),
  BETTER_AUTH_URL: optional("BETTER_AUTH_URL", "http://localhost:3000"),
  /** Must match `BETTER_AUTH_JWT_AUDIENCE` in the Strapi app. */
  JWT_AUDIENCE: optional("JWT_AUDIENCE", "strapi"),
  STRAPI_URL: optional("STRAPI_URL", "http://localhost:1337"),
} as const;
